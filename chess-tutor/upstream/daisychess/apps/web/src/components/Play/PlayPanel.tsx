import { useId, useState } from 'react';
import {
  CUSTOM_INCREMENT,
  CUSTOM_MINUTES,
  customSetting,
  groupedTimeControls,
  LOCAL_TIME_CONTROLS,
  presetOf,
  timeControlLabel,
  TIME_CATEGORY_LABEL,
  toSetting,
  type ClockSetting,
} from '../../clock/timeControls';
import { lockText, useHumanGameLockReason } from '../../live/lock';
import { REASON_TEXT, type EndReason, type GameResult } from '../../play/outcome';
import {
  playEngineUnavailableReason,
  takeBackPlies,
  usePlayStore,
  type ColorChoice,
  type PlayFrom,
  type PlaySetup,
} from '../../play/playStore';
import {
  DEFAULT_STRENGTH,
  findStrength,
  HUMAN_PRESETS,
  MOVE_TIMES,
  STRENGTH_PRESETS,
} from '../../play/strength';
import { humanAvailability, humanEngineReason } from '../../maia/opponentAvailability';
import { useHumanProbe } from '../../maia/opponentHooks';
import { reviewThisGame } from '../../play/reviewThisGame';
import { START_FEN, useGameStore, type Orientation } from '../../store/gameStore';
import { useUiStore } from '../../store/uiStore';
import { isAuthText } from '../../server/tokenMessages';
import { OpenSettingsButton } from '../Settings/OpenSettingsButton';
import styles from './PlayPanel.module.css';

const COLORS: { id: ColorChoice; label: string }[] = [
  { id: 'white', label: 'الأبيض' },
  { id: 'black', label: 'الأسود' },
  { id: 'random', label: 'عشوائي' },
];

const FROMS: { id: PlayFrom; label: string }[] = [
  { id: 'start', label: 'الوضعية الابتدائية' },
  { id: 'current', label: 'الوضعية الحالية' },
];

const colorName = (c: Orientation) => (c === 'white' ? 'الأبيض' : 'الأسود');

function verdict(result: GameResult | undefined, player: Orientation, reason?: EndReason): string {
  if (!result) return 'تم إلغاء المباراة';
  if (reason === 'timeout') {
    const won = (result === '1-0') === (player === 'white');
    return won ? 'انتهى وقت المحرك' : 'انتهى وقتك';
  }
  if (result === '½-½') return 'تعادل';
  const won = (result === '1-0') === (player === 'white');
  return won ? 'فزت' : 'خسرت';
}

const NO_CLOCK = 'none';
const CUSTOM = 'custom';
const GROUPS = groupedTimeControls(LOCAL_TIME_CONTROLS);

/**
 * A number input that keeps what is typed (an empty field or "0." mid-edit) and commits only
 * valid numbers; the committed (clamped) value is shown again on blur.
 */
function NumberField(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onCommit(v: number): void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className={styles.number}>
      <span>{props.label}</span>
      <input
        type="number"
        inputMode="decimal"
        min={props.min}
        max={props.max}
        step={props.step}
        value={draft ?? String(props.value)}
        onChange={(e) => {
          setDraft(e.target.value);
          const v = e.target.valueAsNumber;
          if (Number.isFinite(v) && v >= props.min && v <= props.max) props.onCommit(v);
        }}
        onBlur={(e) => {
          const v = e.target.valueAsNumber;
          if (Number.isFinite(v)) props.onCommit(v);
          setDraft(null);
        }}
      />
    </label>
  );
}

/**
 * "Time control" select (presets by category, Custom, No clock) with the custom inputs. Also
 * used by the Friend tab.
 */
export function TimeControlField({
  value,
  onChange,
}: {
  value: ClockSetting | null;
  onChange(v: ClockSetting | null): void;
}) {
  const preset = presetOf(value);
  const [custom, setCustom] = useState(value !== null && preset === undefined);
  const selected = value === null ? NO_CLOCK : custom || !preset ? CUSTOM : preset.id;
  const current = value ?? toSetting({ minutes: 5, increment: 0 });
  const minutes = current.initialMs / 60_000;
  const increment = current.incrementMs / 1000;
  return (
    <>
      <label className={styles.field}>
        <span>وقت المباراة</span>
        <select
          value={selected}
          onChange={(e) => {
            const v = e.target.value;
            setCustom(v === CUSTOM);
            if (v === NO_CLOCK) onChange(null);
            else if (v === CUSTOM) onChange(current);
            else {
              const t = LOCAL_TIME_CONTROLS.find((x) => x.id === v);
              if (t) onChange(toSetting(t));
            }
          }}
        >
          {GROUPS.map((g) => (
            <optgroup key={g.category} label={TIME_CATEGORY_LABEL[g.category]}>
              {g.list.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </optgroup>
          ))}
          <option value={CUSTOM}>مخصص…</option>
          <option value={NO_CLOCK}>دون ساعة</option>
        </select>
      </label>
      {selected === CUSTOM && (
        <div className={styles.custom}>
          <NumberField
            label="الدقائق"
            value={minutes}
            min={CUSTOM_MINUTES.min}
            max={CUSTOM_MINUTES.max}
            step={0.25}
            onCommit={(m) => onChange(customSetting(m, increment))}
          />
          <NumberField
            label="إضافة (ثوانٍ)"
            value={increment}
            min={CUSTOM_INCREMENT.min}
            max={CUSTOM_INCREMENT.max}
            step={1}
            onCommit={(i) => onChange(customSetting(minutes, i))}
          />
          <span className={styles.note}>{timeControlLabel(current)}</span>
        </div>
      )}
    </>
  );
}

const summaryOf = (playerColor: Orientation, setup: PlaySetup): string => {
  const opponent = findStrength(setup.strength);
  return [
    colorName(playerColor),
    opponent.label,
    setup.timeControl ? timeControlLabel(setup.timeControl) : 'دون ساعة',
    opponent.human
      ? 'بأسلوب بشري'
      : `${setup.timeControl ? 'حتى ' : ''}${MOVE_TIMES.find((t) => t.ms === setup.moveTime)?.label ?? ''}`,
  ].join(' · ');
};

/** "Play vs Engine": setup, running game controls and the result. */
export function PlayPanel() {
  const play = usePlayStore();
  // No WebAssembly SIMD: the browser engine cannot run (probed once, synchronously).
  const unavailable = playEngineUnavailableReason();
  const plies = useGameStore((g) => takeBackPlies(g, play.playerColor, play.fromPly));
  const atTip = useGameStore((g) => g.ply === g.moves.length);
  const hasPosition = useGameStore((g) => g.moves.length > 0 || g.startFen !== START_FEN);
  const hasMoves = useGameStore((g) => g.moves.length > 0);
  const setTab = useUiStore((s) => s.setActiveTab);
  const id = useId();
  const lock = useHumanGameLockReason();
  const { setup } = play;
  const summary = summaryOf(play.playerColor, setup);
  const probe = useHumanProbe(play.mode === 'idle');
  const human = humanAvailability(probe);
  const opponent = findStrength(setup.strength);
  const humanReason = opponent.human ? humanEngineReason(probe, opponent.id) : undefined;
  /** Known reason why Maia levels cannot be chosen (not while the probe is still running). */
  const levelReason = (engineId: string): string | undefined =>
    !human.ok && human.pending ? undefined : humanEngineReason(probe, engineId);
  const humanNote = humanReason ?? (!human.ok && !human.pending ? human.reason : undefined);
  // The browser engine's support only matters for Stockfish.
  const blocked = opponent.human ? undefined : unavailable;

  if (play.mode === 'idle') {
    return (
      <form
        className={styles.panel}
        aria-label="مباراة جديدة ضد المحرك"
        onSubmit={(e) => {
          e.preventDefault();
          play.start();
        }}
      >
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>لون قطعك</legend>
          <div className={styles.segmented}>
            {COLORS.map((c) => (
              <label key={c.id} className={styles.segment}>
                <input
                  type="radio"
                  name={`${id}-color`}
                  value={c.id}
                  checked={setup.color === c.id}
                  onChange={() => play.setSetup({ color: c.id })}
                />
                <span>{c.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>ابدأ من</legend>
          <div className={styles.segmented}>
            {FROMS.map((f) => (
              <label key={f.id} className={styles.segment}>
                <input
                  type="radio"
                  name={`${id}-from`}
                  value={f.id}
                  checked={(hasPosition ? setup.from : 'start') === f.id}
                  disabled={f.id === 'current' && !hasPosition}
                  onChange={() => play.setSetup({ from: f.id })}
                />
                <span>{f.label}</span>
              </label>
            ))}
          </div>
          {!hasPosition && (
            <p className={styles.note}>
              العب أو حمّل بعض النقلات أولاً للمتابعة من الوضعية الحالية.
            </p>
          )}
        </fieldset>
        <label className={styles.field}>
          <span>قوة المحرك</span>
          <select
            value={setup.strength}
            onChange={(e) => play.setSetup({ strength: e.target.value })}
            aria-describedby={humanNote ? `${id}-human` : undefined}
          >
            <optgroup label="Stockfish (محرك محلي)">
              {STRENGTH_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="خصم بأسلوب بشري (خادم)">
              {HUMAN_PRESETS.map((p) => {
                const reason = levelReason(p.id);
                return (
                  <option
                    key={p.id}
                    value={p.id}
                    // The selected (persisted) level stays selectable so the select shows it.
                    disabled={reason !== undefined && p.id !== setup.strength}
                    title={reason}
                  >
                    {reason ? `${p.label} (غير متاح)` : p.label}
                  </option>
                );
              })}
            </optgroup>
          </select>
        </label>
        {humanNote && (
          <p
            className={opponent.human ? styles.error : styles.note}
            id={`${id}-human`}
            data-testid="maia-unavailable"
          >
            خصم بأسلوب بشري (Maia): {humanNote}
          </p>
        )}
        {humanNote && isAuthText(humanNote) && <OpenSettingsButton className={styles.settingsLink} />}
        {opponent.human ? (
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={setup.varyMoves !== false}
              onChange={(e) => play.setSetup({ varyMoves: e.target.checked })}
            />
            <span>تنويع النقلات</span>
          </label>
        ) : (
          <label className={styles.field}>
            <span>زمن التفكير</span>
            <select
              value={setup.moveTime}
              onChange={(e) => play.setSetup({ moveTime: Number(e.target.value) })}
            >
              {MOVE_TIMES.map((t) => (
                <option key={t.ms} value={t.ms}>
                  {t.label} لكل نقلة
                </option>
              ))}
            </select>
          </label>
        )}
        <TimeControlField
          value={setup.timeControl ?? null}
          onChange={(timeControl) => play.setSetup({ timeControl })}
        />
        {opponent.human && (
          <p className={styles.note}>
            {opponent.label} يلعب نقلات مشابهة لما يختاره لاعبو Lichess بهذا التصنيف (Maia، على
            خادم المحرك). عند تفعيل &quot;تنويع النقلات&quot; لا يختار دائماً النقلة الأكثر احتمالاً
            .
          </p>
        )}
        <p className={styles.note}>
          يتوقف التحليل المباشر أثناء المباراة ويُستأنف بعدها.
          {setup.timeControl && !opponent.human
            ? ' عند استخدام الساعة، لا يتجاوز تفكير المحرك الزمن المحدد، ويقل عندما ينخفض رصيده.'
            : ''}
        </p>
        {(lock === 'live' || lock === 'room') && (
          <p className={styles.error} id={`${id}-locked`}>
            {lock === 'live' ? 'هناك مباراة مباشرة جارية.' : 'هناك مباراة مع صديق جارية.'}{' '}
            {lockText(lock)}
          </p>
        )}
        {blocked && !play.message && (
          <p className={styles.error} data-testid="play-engine-unavailable">
            لا يستطيع المحرك اللعب في هذا المتصفح: {blocked}.
          </p>
        )}
        {play.message && <p className={styles.error}>{play.message}</p>}
        <button
          type="submit"
          className={styles.primary}
          disabled={lock === 'live' || lock === 'room' || blocked !== undefined}
          aria-describedby={lock === 'live' || lock === 'room' ? `${id}-locked` : undefined}
        >
          ابدأ
        </button>
        {hasMoves && (
          <button
            type="button"
            disabled={lock === 'live' || lock === 'room' || blocked !== undefined}
            onClick={() => play.start({ from: 'current' })}
          >
            العب من هنا
          </button>
        )}
      </form>
    );
  }

  if (play.mode === 'playing') {
    const status = play.thinking
      ? opponent.human
        ? `${opponent.label} thinking…`
        : 'المحرك يفكر…'
      : atTip
        ? 'دورك'
        : 'دورك (انتقل إلى آخر نقلة لتتمكن من اللعب)';
    return (
      <div className={styles.panel}>
        <p className={styles.meta}>{summary}</p>
        <p
          className={play.thinking ? styles.status : `${styles.status} ${styles.statusYou}`}
          data-testid="play-status"
          role="status"
          aria-live="polite"
        >
          {status}
        </p>
        {/* On phones the game controls are in the action bar under the board (M29-6). */}
        <div className={styles.row} data-phone-bar>
          <button type="button" onClick={play.takeBack} disabled={play.thinking || plies === 0}>
            تراجع عن النقلة
          </button>
          <button type="button" onClick={play.resign}>
            استسلام
          </button>
          <button type="button" onClick={play.stop}>
            إيقاف
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.panel}>
      <p className={styles.meta}>{summary}</p>
      <div className={styles.result} role="status" aria-live="polite">
        <span className={styles.score} data-testid="play-result">
          {play.result ?? '*'}
        </span>
        <span>
          <strong data-testid="play-verdict">
            {verdict(play.result, play.playerColor, play.reason)}
          </strong>
          {play.reason && play.reason !== 'timeout' && <> — {REASON_TEXT[play.reason]}</>}
        </span>
      </div>
      {play.message && (
        <p className={styles.error} role="alert">
          {play.message}
        </p>
      )}
      {opponent.human && play.reason === 'engine_error' && (
        <div className={styles.row}>
          <button
            type="button"
            className={styles.primary}
            data-testid="play-switch-stockfish"
            disabled={unavailable !== undefined}
            onClick={() => play.start({ from: 'current', strength: DEFAULT_STRENGTH })}
          >
            تابع ضد Stockfish
          </button>
        </div>
      )}
      <div className={styles.row}>
        {/* data-phone-bar: on phones these are in the action bar under the board (M29-6). */}
        <button type="button" className={styles.primary} onClick={play.rematch} data-phone-bar>
          إعادة المباراة
        </button>
        <button type="button" onClick={() => void reviewThisGame(setTab)} data-phone-bar>
          مراجعة هذه المباراة
        </button>
        {hasMoves && (
          <button type="button" onClick={() => play.start({ from: 'current' })}>
            العب من هنا
          </button>
        )}
        <button type="button" onClick={play.stop} data-phone-bar>
          إعداد مباراة جديدة
        </button>
      </div>
    </div>
  );
}
