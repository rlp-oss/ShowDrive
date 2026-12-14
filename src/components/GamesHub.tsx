import React, { useState } from 'react';
import {
  RoomState,
  User,
  SongRequest,
  PlayerScore,
  TriviaState,
  TriviaTopic,
  EraTarget,
  BalloonPrize,
  SpeedTrapQuestionType,
  SpeedTrapSong,
  WheelPrizeTier,
  CompetitionStatus,
  CompetitionPrize,
  KaraokeCompetition,
} from '../types';
import { SingerBingoJackpotHost } from './SingerBingoJackpotHost';
import { SpeedTrapHost } from './SpeedTrapHost';
import { BalloonGameHost } from './BalloonGameHost';
import { TriviaBoard } from './TriviaBoard';
import { WheelHostManager } from './WheelHostManager';
import { KaraokeCompetitionHost } from './KaraokeCompetitionHost';
import { HostPollController } from './HostPollController';
import { socketClient } from '../services/socket';
import {
  Trophy,
  Zap,
  HelpCircle,
  BarChart3,
  Sparkles,
  Gamepad2,
} from 'lucide-react';

export type GameSubTab =
  | 'bingo'
  | 'speed_trap'
  | 'balloons'
  | 'trivia'
  | 'wheel'
  | 'competition'
  | 'polls';

interface GamesHubProps {
  roomState: RoomState;
  currentUser: User | null;
  songQueue: SongRequest[];
  currentSong: SongRequest | null;
  leaderboard: PlayerScore[];
  triviaState: TriviaState;
  hostAnswerIndex?: number;
  crowdEraFilter: EraTarget;
  activePoll?: RoomState['activePoll'];
  karaokeCompetition?: KaraokeCompetition;
  onSetMode: (mode: RoomState['activeMode']) => void;
  onStartTriviaQuestion: (topic?: TriviaTopic, era?: EraTarget, questionId?: string) => void;
  onRevealTriviaAnswer: () => void;
  onNextTriviaRound: () => void;
  onResetTrivia: () => void;
  onSelectTriviaAnswer?: (optionIndex: number, timeElapsedMs: number) => void;
  onEraFilterChange: (era: EraTarget) => void;
  onStartBalloonGame?: () => void;
  onSelectBalloonContestant?: (contestantId: string, contestantName: string) => void;
  onChooseBalloon?: (balloonId: string) => void;
  onOfferBalloonBarter?: (points: number) => void;
  onAcceptBalloonBarter?: () => void;
  onKeepBalloon?: () => void;
  onTradeBalloon?: (newBalloonId: string) => void;
  onRevealFinalBalloon?: () => void;
  onUpdateBalloonPrizes?: (prizes: BalloonPrize[]) => void;
  onResetBalloonGame?: () => void;
  onStartSpeedTrapRound?: (roundNumber?: number, isFinalRound?: boolean, songId?: string) => void;
  onStartSpeedTrapQuestion?: (questionType: SpeedTrapQuestionType) => void;
  onRevealSpeedTrapAnswer?: () => void;
  onNextSpeedTrapQuestion?: () => void;
  onAdvanceSpeedTrapRound?: (nextRoundNumber?: number, isFinalRound?: boolean) => void;
  onResetSpeedTrapGame?: () => void;
  onAddSpeedTrapSong?: (song: SpeedTrapSong) => void;
  onStartWheelGame?: (roundNumber?: number) => void;
  onChooseWheelSpinner?: (singerId?: string) => void;
  onSpinWheel?: (initiatedBy: string) => void;
  onResetWheelGame?: (resetNightWinners?: boolean) => void;
  onUpdateWheelPrizes?: (prizeLadder: WheelPrizeTier[]) => void;
  onSetCompetitionPerformer?: (contestantId: string | null) => void;
  onUpdateCompetitionStatus?: (status: CompetitionStatus) => void;
  onAssignCompetitionJudge?: (judgeNumber: number, userId?: string, username?: string, title?: string) => void;
  onAdvanceCompetitionRound?: (roundIndex: number, advancedContestantIds: string[]) => void;
  onUpdateCompetitionPrizes?: (prizes: CompetitionPrize[]) => void;
  onUpdateCompetitionRules?: (text: string, shareWithEntrants?: boolean) => void;
  onGenerateCompetitionRules?: (style?: 'tournament' | 'lounge' | 'battle') => void;
  onAddCompetitionContestant?: (singerId: string, singerName: string, songTitle: string, artist: string, vocalGenre: string) => void;
  onStartPoll?: (question: string, options: string[]) => void;
  onClosePoll?: () => void;
  onClearPoll?: () => void;
  initialGameTab?: GameSubTab;
}

export const GamesHub: React.FC<GamesHubProps> = ({
  roomState,
  currentUser,
  songQueue,
  currentSong,
  leaderboard,
  triviaState,
  hostAnswerIndex,
  crowdEraFilter,
  activePoll,
  karaokeCompetition,
  onSetMode,
  onStartTriviaQuestion,
  onRevealTriviaAnswer,
  onNextTriviaRound,
  onResetTrivia,
  onSelectTriviaAnswer,
  onEraFilterChange,
  onStartBalloonGame,
  onSelectBalloonContestant,
  onChooseBalloon,
  onOfferBalloonBarter,
  onAcceptBalloonBarter,
  onKeepBalloon,
  onTradeBalloon,
  onRevealFinalBalloon,
  onUpdateBalloonPrizes,
  onResetBalloonGame,
  onStartSpeedTrapRound,
  onStartSpeedTrapQuestion,
  onRevealSpeedTrapAnswer,
  onNextSpeedTrapQuestion,
  onAdvanceSpeedTrapRound,
  onResetSpeedTrapGame,
  onAddSpeedTrapSong,
  onStartWheelGame,
  onChooseWheelSpinner,
  onSpinWheel,
  onResetWheelGame,
  onUpdateWheelPrizes,
  onSetCompetitionPerformer,
  onUpdateCompetitionStatus,
  onAssignCompetitionJudge,
  onAdvanceCompetitionRound,
  onUpdateCompetitionPrizes,
  onUpdateCompetitionRules,
  onGenerateCompetitionRules,
  onAddCompetitionContestant,
  onStartPoll,
  onClosePoll,
  onClearPoll,
  initialGameTab = 'bingo',
}) => {
  const [activeGame, setActiveGame] = useState<GameSubTab>(initialGameTab);

  const gameNavItems: { id: GameSubTab; label: string; icon: string; badge?: string; modeKey?: any }[] = [
    { id: 'bingo', label: 'Singer Bingo Jackpot', icon: '🎰', badge: 'Active Pool', modeKey: 'music_bingo' },
    { id: 'speed_trap', label: 'Speed Trap', icon: '⚡', badge: '5,000 pts', modeKey: 'speed_trap' },
    { id: 'balloons', label: '12 Balloons', icon: '🎈', badge: 'Barter', modeKey: 'balloons' },
    { id: 'trivia', label: 'Trivia Show', icon: '🎯', badge: 'Live Q&A', modeKey: 'trivia' },
    { id: 'wheel', label: 'Prize Wheel', icon: '🎡', badge: 'Spin', modeKey: 'wheel' },
    { id: 'competition', label: 'Vocal Contest', icon: '🏆', badge: 'Judged', modeKey: 'competition' },
    { id: 'polls', label: 'Live Polls', icon: '📊', badge: 'Crowd Vote', modeKey: 'polls' },
  ];

  const handleSelectGame = (gameId: GameSubTab, modeKey?: any) => {
    setActiveGame(gameId);
    if (modeKey) {
      onSetMode(modeKey);
    }
  };

  return (
    <div className="w-full flex flex-col space-y-3">
      {/* COMPACT TOP SUB-TAB STRIP */}
      <div className="bg-neutral-900/90 border border-neutral-800 rounded-2xl p-1.5 flex items-center justify-between gap-2 overflow-x-auto shadow-md">
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center gap-1 px-2.5 py-1 text-xs font-black uppercase tracking-wider text-amber-400 bg-amber-500/10 rounded-xl border border-amber-500/20">
            <Gamepad2 className="w-3.5 h-3.5" />
            <span>Games Hub</span>
          </div>

          <div className="h-5 w-px bg-neutral-800 mx-1 hidden sm:block" />

          {gameNavItems.map((item) => {
            const isActive = activeGame === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectGame(item.id, item.modeKey)}
                className={`py-1.5 px-3 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-amber-500 text-neutral-950 font-black shadow-md'
                    : 'bg-neutral-950/70 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-800'
                }`}
              >
                <span>{item.icon}</span>
                <span>{item.label}</span>
                {item.badge && (
                  <span
                    className={`text-[9px] px-1.5 py-0.2 rounded font-mono font-semibold ${
                      isActive
                        ? 'bg-neutral-950/20 text-neutral-950'
                        : 'bg-neutral-800 text-neutral-400'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Quick Mode Status Badge */}
        <div className="hidden lg:flex items-center gap-2 px-3 py-1 bg-neutral-950 border border-neutral-800 rounded-xl text-[11px] font-mono shrink-0">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-neutral-400">Audience Mode:</span>
          <span className="text-white font-bold uppercase">{roomState.activeMode}</span>
        </div>
      </div>

      {/* GAME CONTENT CONTAINER (ONE SCREEN PER GAME, NO SCROLL OVERLOAD) */}
      <div className="w-full">
        {activeGame === 'bingo' && (
          <div className="w-full">
            <SingerBingoJackpotHost
              state={roomState.singerBingoJackpotState || roomState.singoBingoState}
              songQueue={songQueue}
              onUpdateState={(nextState) => {
                socketClient.send({
                  type: 'UPDATE_SINGER_BINGO_JACKPOT',
                  payload: nextState,
                });
              }}
              onAnnounceJackpotWinner={(winnerName, songTitle, amount) => {
                socketClient.send({
                  type: 'ANNOUNCE_SINGER_BINGO_JACKPOT_WINNER',
                  payload: { winnerName, songTitle, amount },
                });
              }}
            />
          </div>
        )}

        {activeGame === 'speed_trap' && roomState.speedTrapState && (
          <div className="w-full">
            <SpeedTrapHost
              speedTrapState={roomState.speedTrapState}
              onStartRound={onStartSpeedTrapRound || (() => {})}
              onStartQuestion={onStartSpeedTrapQuestion || (() => {})}
              onRevealAnswer={onRevealSpeedTrapAnswer || (() => {})}
              onNextQuestion={onNextSpeedTrapQuestion || (() => {})}
              onAdvanceRound={onAdvanceSpeedTrapRound || (() => {})}
              onResetGame={onResetSpeedTrapGame || (() => {})}
              onAddSong={onAddSpeedTrapSong || (() => {})}
            />
          </div>
        )}

        {activeGame === 'balloons' && roomState.balloonGameState && (
          <div className="w-full">
            <BalloonGameHost
              balloonGameState={roomState.balloonGameState}
              roomState={roomState}
              onSelectContestant={onSelectBalloonContestant || (() => {})}
              onChooseBalloon={onChooseBalloon || (() => {})}
              onOfferBarter={onOfferBalloonBarter || (() => {})}
              onAcceptBarter={onAcceptBalloonBarter || (() => {})}
              onKeepBalloon={onKeepBalloon || (() => {})}
              onTradeBalloon={onTradeBalloon || (() => {})}
              onRevealFinalBalloon={onRevealFinalBalloon || (() => {})}
              onUpdatePrizes={onUpdateBalloonPrizes || (() => {})}
              onResetGame={onResetBalloonGame || (() => {})}
            />
          </div>
        )}

        {activeGame === 'trivia' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 w-full">
            <div className="lg:col-span-8">
              <TriviaBoard
                triviaState={triviaState}
                leaderboard={leaderboard}
                currentUserId={currentUser?.id}
                isHost={true}
                selectedAnswerIndex={hostAnswerIndex}
                onSelectAnswer={onSelectTriviaAnswer}
                onStartQuestion={onStartTriviaQuestion}
                onRevealAnswer={onRevealTriviaAnswer}
                onNextRound={onNextTriviaRound}
                onResetTrivia={onResetTrivia}
                crowdEraFilter={crowdEraFilter}
                onEraFilterChange={onEraFilterChange}
              />
            </div>
            <div className="lg:col-span-4 bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-2">
              <span className="text-xs font-black uppercase text-neutral-400 tracking-wider block">
                Top Trivia Leaderboard
              </span>
              <div className="space-y-1.5 max-h-[500px] overflow-y-auto pr-1">
                {leaderboard.slice(0, 10).map((player, idx) => (
                  <div
                    key={player.playerId}
                    className="flex items-center justify-between p-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded font-mono font-bold text-[10px] bg-neutral-800 text-neutral-300 flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <span className="font-bold text-white truncate max-w-[140px]">{player.username}</span>
                    </div>
                    <span className="font-mono font-bold text-fuchsia-400">{player.score.toLocaleString()} pts</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeGame === 'wheel' && (
          <div className="w-full">
            <WheelHostManager
              wheelState={roomState.wheelGameState}
              songQueue={songQueue}
              currentSong={currentSong}
              onStartWheelGame={onStartWheelGame || (() => {})}
              onChooseSpinner={onChooseWheelSpinner || (() => {})}
              onSpinWheel={onSpinWheel || (() => {})}
              onResetWheelGame={onResetWheelGame || (() => {})}
              onUpdatePrizes={onUpdateWheelPrizes}
            />
          </div>
        )}

        {activeGame === 'competition' && karaokeCompetition && (
          <div className="w-full">
            <KaraokeCompetitionHost
              competition={karaokeCompetition}
              currentUser={currentUser}
              onSetPerformer={onSetCompetitionPerformer || (() => {})}
              onUpdateStatus={onUpdateCompetitionStatus || (() => {})}
              onAssignJudge={onAssignCompetitionJudge || (() => {})}
              onAdvanceRound={onAdvanceCompetitionRound || (() => {})}
              onUpdatePrizes={onUpdateCompetitionPrizes || (() => {})}
              onUpdateRules={onUpdateCompetitionRules || (() => {})}
              onGenerateRules={onGenerateCompetitionRules || (() => {})}
              onAddContestant={onAddCompetitionContestant || (() => {})}
            />
          </div>
        )}

        {activeGame === 'polls' && (
          <div className="max-w-4xl mx-auto w-full">
            <HostPollController
              activePoll={activePoll || null}
              onStartPoll={onStartPoll || (() => {})}
              onClosePoll={onClosePoll || (() => {})}
              onClearPoll={onClearPoll || (() => {})}
            />
          </div>
        )}
      </div>
    </div>
  );
};
