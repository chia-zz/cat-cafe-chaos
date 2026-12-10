import { useCallback, useEffect, useRef, useState } from 'react';
import GameHud from './GameHud.jsx';
import OrderBoard from './OrderBoard.jsx';
import CookingStation from './CookingStation.jsx';
import CatCharacter from './CatCharacter.jsx';
import PlayerBadge from './PlayerBadge.jsx';
import FishPill from './FishPill.jsx';
import SummonButton from './SummonButton.jsx';
import { EventBanner, EventBar } from './EventNotification.jsx';
import { UiIcon } from './art/SceneArt.jsx';
import LanguageSwitcher from './LanguageSwitcher.jsx';
import { useI18n } from '../i18n/index.js';
import { useGameEngine } from '../hooks/useGameEngine.js';
import { GAME_CONFIG } from '../utils/gameConfig.js';
import { getResult, isLuckyActive, summonBlockReason } from '../utils/gameLogic.js';
import { wallet } from '../utils/wallet.js';
import { openShop } from '../utils/platformBridge.js';

/** 遊戲效果 → 音效對照 */
const EFFECT_SOUNDS = {
  spawn: 'meow',
  select: 'click',
  blocked: 'click',
  wrong: 'wrong',
  timeout: 'angry',
  combo: 'combo',
  wipe: 'wipe',
  summon: 'lucky',
  cleaned: 'correct',
  go: 'go',
  gameover: 'gameover',
};

export default function GameScreen({ audio, soundOn, onToggleSound, onFinish, onQuit }) {
  const { t } = useI18n();
  const [burst, setBurst] = useState(null);
  const [shake, setShake] = useState(null);
  const [summonHint, setSummonHint] = useState(null);
  const finishTimer = useRef(0);
  const hintTimer = useRef(0);
  const counter = useRef(0);

  const handleEffects = useCallback(
    (effects, state) => {
      for (const fx of effects) {
        switch (fx.type) {
          case 'correct':
            counter.current += 1;
            setBurst({ id: fx.ingredientId, n: counter.current });
            audio.play(fx.ready ? 'serve' : 'correct');
            break;
          case 'wrong':
            counter.current += 1;
            setShake({ id: fx.ingredientId, n: counter.current });
            audio.play('wrong');
            break;
          case 'served':
            audio.play(fx.lucky ? 'lucky' : 'serve');
            break;
          case 'event':
            audio.play(fx.eventId === 'luckyCat' ? 'lucky' : fx.eventId === 'changeOrder' ? 'meow' : 'event');
            break;
          case 'phase':
            audio.play('event');
            break;
          case 'gameover': {
            audio.play('gameover');
            const result = getResult(state);
            window.clearTimeout(finishTimer.current);
            finishTimer.current = window.setTimeout(() => onFinish(result), 1700);
            break;
          }
          default:
            if (EFFECT_SOUNDS[fx.type]) audio.play(EFFECT_SOUNDS[fx.type]);
        }
      }
    },
    [audio, onFinish],
  );

  const { state, select, addIngredient, serve, clean, pause, resume, summonLucky } = useGameEngine({
    onEffects: handleEffects,
  });

  useEffect(
    () => () => {
      window.clearTimeout(finishTimer.current);
      window.clearTimeout(hintTimer.current);
    },
    [],
  );

  const showSummonHint = (key) => {
    counter.current += 1;
    setSummonHint({ key, id: counter.current });
    window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setSummonHint(null), 1800);
  };

  /** 花小魚乾召喚招財貓；不夠就暫停並打開商店 */
  const handleSummon = () => {
    audio.unlock();
    const outcome = summonLucky(() => wallet.spend(GAME_CONFIG.luckySummon.cost));
    if (outcome === 'ok') {
      setSummonHint(null);
      return;
    }
    audio.play('click');
    if (outcome === 'unpaid') {
      pause();
      openShop();
    }
    if (outcome !== 'notPlaying') showSummonHint(outcome === 'unpaid' ? 'notEnough' : outcome);
  };

  const phase = GAME_CONFIG.phases[state.phaseIndex];
  const lucky = isLuckyActive(state);
  const selected = state.orders.find((o) => o.id === state.selectedId && o.status === 'waiting') ?? null;
  const spill = state.event?.type === 'milkSpill' ? state.event : null;
  const playing = state.status === 'playing';

  const unlockAnd = (fn) => (arg) => {
    audio.unlock();
    fn(arg);
  };

  return (
    <div
      className={`game-screen phase-${phase.id} ${lucky ? 'is-lucky' : ''} ${state.status === 'paused' ? 'is-paused' : ''}`}
    >
      <GameHud
        timeLeft={GAME_CONFIG.duration - state.elapsed}
        score={state.score}
        combo={state.combo}
        rush={phase.rush}
        onPause={pause}
      />

      <OrderBoard
        orders={state.orders}
        selectedId={state.selectedId}
        lucky={lucky}
        elapsed={state.elapsed}
        floaters={state.floaters}
        onSelect={unlockAnd(select)}
      >
        <EventBanner banner={state.banner} />
        <SummonButton
          used={state.luckySummons}
          blocked={summonBlockReason(state) !== null}
          hint={summonHint}
          onSummon={handleSummon}
        />
      </OrderBoard>

      <EventBar event={state.event} elapsed={state.elapsed} rush={phase.rush} />

      <CookingStation
        order={selected}
        spill={spill}
        message={state.message}
        playing={playing}
        burst={burst}
        shake={shake}
        onIngredient={unlockAnd(addIngredient)}
        onServe={unlockAnd(serve)}
        onClean={unlockAnd(clean)}
      />

      {state.status === 'ready' && (
        <div className="overlay overlay-ready" aria-live="assertive">
          <span className="ready-count" key={Math.ceil(state.readyLeft)}>
            {Math.ceil(state.readyLeft)}
          </span>
          <span className="ready-text">{t('game.preparing')}</span>
        </div>
      )}

      {state.status === 'paused' && (
        <div className="overlay overlay-pause" role="dialog" aria-modal="true" aria-label={t('game.pauseAria')}>
          <div className="pause-card">
            <div className="pause-top">
              <PlayerBadge className="pause-player" />
              <FishPill />
            </div>
            <CatCharacter catId="white" mood="happy" className="pause-cat" />
            <h2>{t('game.pauseTitle')}</h2>
            <p>{t('game.pauseText')}</p>
            <button type="button" className="btn btn-primary" onClick={unlockAnd(resume)} autoFocus>
              {t('game.resume')}
            </button>
            <div className="pause-actions">
              <button type="button" className="btn btn-ghost" onClick={onToggleSound}>
                <UiIcon name={soundOn ? 'sound-on' : 'sound-off'} />
                {t('game.sound', { state: t(soundOn ? 'game.on' : 'game.off') })}
              </button>
              <button type="button" className="btn btn-ghost" onClick={onQuit}>
                {t('game.home')}
              </button>
            </div>
            <LanguageSwitcher className="pause-lang" />
          </div>
        </div>
      )}

      {state.status === 'over' && (
        <div className="overlay overlay-over" aria-live="assertive">
          <span className="closing-sign">{t('game.closed')}</span>
        </div>
      )}
    </div>
  );
}
