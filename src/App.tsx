/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {BookOpen} from 'lucide-react';
import {useCallback, useEffect, useRef, useState} from 'react';
import {ControlDock} from './components/ControlDock';
import {FpvReticle} from './components/FpvReticle';
import {RulesModal} from './components/RulesModal';
import {DroneSoccerEngine} from './sim/DroneSoccerEngine';
import {
  DEFAULT_TUNING,
  SPEED_GEARS,
  loadBestShotSec,
  loadSavedTuning,
  saveBestShotSec,
  saveTuning,
  type FlightTuning,
  type SimEvent,
  type TelemetrySnapshot,
} from './types/drone';

const INITIAL_TELEMETRY: TelemetrySnapshot = {
  altitudeM: 1.85,
  speedMs: 0,
  verticalSpeedMs: 0,
  pitchDeg: 0,
  rollDeg: 0,
  yawDeg: 0,
  voltageV: 25.2,
  voltageSagV: 0,
  batteryPct: 100,
  totalCurrentA: 1.2,
  usedMah: 0,
  capacityMah: 1300,
  throttleCmdPct: 45,
  gear: DEFAULT_TUNING.gear,
  flightMode: DEFAULT_TUNING.flightMode,
  altHold: DEFAULT_TUNING.altHold,
  stallLocked: false,
  stallCooldownSec: 0,
  lowVoltageWarning: false,
  motors: [
    {rpm: 0, rpmPct: 0, currentA: 0, tempC: 32, stalled: false, overheat: false},
    {rpm: 0, rpmPct: 0, currentA: 0, tempC: 32, stalled: false, overheat: false},
    {rpm: 0, rpmPct: 0, currentA: 0, tempC: 32, stalled: false, overheat: false},
    {rpm: 0, rpmPct: 0, currentA: 0, tempC: 32, stalled: false, overheat: false},
  ],
  shotTimerSec: 0,
  distanceToGoalM: 8.6,
  goalBearingDeg: 0,
  goalElevationDeg: 8.6,
  goalInFront: true,
  score: {
    goals: 0,
    shotsAttempted: 0,
    bestShotSec: null,
    lastShotSec: null,
    blocksByAi: 0,
    rimHits: 0,
  },
  keys: {
    w: false,
    s: false,
    a: false,
    d: false,
    ArrowUp: false,
    ArrowDown: false,
    ArrowLeft: false,
    ArrowRight: false,
  },
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DroneSoccerEngine | null>(null);
  const tuningRef = useRef<FlightTuning>(loadSavedTuning());
  const eventTimerRef = useRef<number>(0);

  const [tuning, setTuning] = useState<FlightTuning>(tuningRef.current);
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(INITIAL_TELEMETRY);
  const [dockOpen, setDockOpen] = useState<boolean>(true);
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);
  const [penaltyActive, setPenaltyActive] = useState<boolean>(false);
  const [activeEvent, setActiveEvent] = useState<SimEvent | null>(null);
  const [contextLost, setContextLost] = useState<boolean>(false);
  const penaltyStartGoalsRef = useRef<number>(0);

  const updateTuning = useCallback((patch: Partial<FlightTuning>) => {
    setTuning((prev) => {
      const next = {...prev, ...patch};
      tuningRef.current = next;
      saveTuning(next);
      engineRef.current?.updateTuning(next);
      return next;
    });
  }, []);

  const handleEvent = useCallback((event: SimEvent) => {
    if (event.kind === 'goal') {
      setPenaltyActive(false);
    }
    setActiveEvent(event);
    window.clearTimeout(eventTimerRef.current);
    eventTimerRef.current = window.setTimeout(() => {
      setActiveEvent((curr) => (curr && curr.id === event.id ? null : curr));
    }, event.kind === 'goal' ? 2400 : 1800);
  }, []);

  const handleToggleDock = useCallback(() => {
    setDockOpen((prev) => !prev);
  }, []);

  useEffect(() => {
    engineRef.current?.setPaused(rulesOpen);
  }, [rulesOpen]);

  // Monitor 10-second 1v1 penalty shootout timeout
  useEffect(() => {
    if (!penaltyActive || rulesOpen) return;
    if (telemetry.score.goals > penaltyStartGoalsRef.current) {
      setPenaltyActive(false);
      return;
    }
    if (telemetry.shotTimerSec >= 10.0) {
      setPenaltyActive(false);
      handleEvent({
        id: Date.now(),
        kind: 'stall',
        message: '罰球超時（10.0s 未進球）',
        detail: '按 R 或從規則視窗重新挑戰',
      });
    }
  }, [penaltyActive, rulesOpen, telemetry.score.goals, telemetry.shotTimerSec, handleEvent]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const bestSec = loadBestShotSec();
    const engine = new DroneSoccerEngine(container, tuningRef.current, bestSec, {
      onTelemetry: (snap) => {
        setTelemetry(snap);
        if (snap.score.bestShotSec !== null) {
          saveBestShotSec(snap.score.bestShotSec);
        }
      },
      onEvent: handleEvent,
      onTuningChange: updateTuning,
      onToggleDock: handleToggleDock,
      onContextLost: setContextLost,
    });
    engineRef.current = engine;

    return () => {
      window.clearTimeout(eventTimerRef.current);
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleEvent, handleToggleDock, updateTuning]);

  const handleResetDrone = useCallback(() => {
    engineRef.current?.resetDrone();
  }, []);

  const handleSwapBattery = useCallback(() => {
    engineRef.current?.swapBattery();
  }, []);

  const handleClearStall = useCallback(() => {
    engineRef.current?.clearStall();
  }, []);

  const handleResetScore = useCallback(() => {
    saveBestShotSec(null);
    engineRef.current?.resetScore();
  }, []);

  const handleStartPenaltyDrill = useCallback(() => {
    setRulesOpen(false);
    updateTuning({practiceMode: 'keeper'});
    penaltyStartGoalsRef.current = telemetry.score.goals;
    setPenaltyActive(true);
    engineRef.current?.startPenaltyKick();
  }, [updateTuning, telemetry.score.goals]);

  const gearObj = SPEED_GEARS[tuning.gear - 1];
  const penaltyRemainingSec = Math.max(0, 10 - telemetry.shotTimerSec);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#090C12] text-slate-100">
      {/* Isolated WebGL Canvas Container */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Minimal Top-Left Branding & Clean Unboxed Score/Status Line */}
      <header className="pointer-events-none fixed left-5 right-5 top-4 z-10 flex items-baseline justify-between gap-6">
        <div className="flex items-baseline gap-3 whitespace-nowrap">
          <h1
            className="text-base font-bold tracking-wide text-slate-100 sm:text-lg"
            style={{fontFamily: 'var(--font-display)'}}
          >
            F9A 無人機足球 3D 訓練場
          </h1>
          <span className="hidden text-xs text-slate-400 sm:inline">
            Class 40 · 16 × 7 m
          </span>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs tabular-nums text-slate-300 whitespace-nowrap">
          <div className="flex items-baseline gap-2.5">
            <span>
              進球 <strong className="text-emerald-300">{telemetry.score.goals}</strong>
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span>計時 {telemetry.shotTimerSec.toFixed(1)}s</span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="text-cyan-300">{gearObj.shortLabel} {gearObj.label}</span>
            <span className="hidden text-slate-600 sm:inline" aria-hidden="true">·</span>
            <span className="hidden sm:inline">
              {tuning.flightMode === 'angle' ? 'Angle' : 'Acro'}
              {tuning.altHold ? ' · 定高' : ''}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setRulesOpen(true)}
            className="pointer-events-auto flex items-center gap-1.5 rounded-md border border-slate-700/80 bg-[#0d121b]/90 px-2.5 py-1 text-xs font-sans font-medium text-slate-200 transition-colors hover:border-cyan-500/60 hover:bg-slate-800 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <BookOpen className="h-3.5 w-3.5 text-cyan-300" />
            <span>歷史與規則</span>
          </button>
        </div>
      </header>

      {/* 1v1 Penalty Kick Active Countdown */}
      {penaltyActive && !rulesOpen && (
        <div className="pointer-events-none fixed inset-x-0 top-14 z-20 flex justify-center">
          <div className="border border-amber-400/70 bg-[#1a1308]/92 px-4 py-1.5 font-mono text-xs font-medium text-amber-200 tabular-nums">
            <span>1v1 罰球演練</span>
            <span className="mx-2 text-amber-500/60">·</span>
            <span>剩餘 {penaltyRemainingSec.toFixed(1)}s</span>
          </div>
        </div>
      )}

      {/* Center Transient Event Toast (Goal / Stall / Gear / Mode) */}
      {activeEvent && (
        <div
          className={`pointer-events-none fixed inset-x-0 z-20 flex justify-center ${
            penaltyActive && !rulesOpen ? 'top-24' : 'top-14'
          }`}
        >
          <div
            className={`px-4 py-1.5 font-mono text-xs font-medium tracking-wide border ${
              activeEvent.kind === 'goal'
                ? 'border-emerald-400/70 bg-emerald-950/90 text-emerald-200'
                : activeEvent.kind === 'stall' || activeEvent.kind === 'lowbat'
                  ? 'border-red-400/70 bg-red-950/90 text-red-200'
                  : 'border-cyan-500/45 bg-[#0d121b]/90 text-slate-100'
            }`}
          >
            <span>{activeEvent.message}</span>
            {activeEvent.detail && (
              <>
                <span className="mx-2 opacity-50">·</span>
                <span className="tabular-nums opacity-90">{activeEvent.detail}</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* FPV Reticle, Artificial Horizon & Minimal Corner Telemetry */}
      <FpvReticle
        telemetry={telemetry}
        cameraMode={tuning.cameraMode}
        showCageFrame={tuning.showCageFrameInFpv}
      />

      {/* Unified Collapsible Bottom Control Dock */}
      <ControlDock
        open={dockOpen}
        onToggleOpen={handleToggleDock}
        tuning={tuning}
        telemetry={telemetry}
        onUpdateTuning={updateTuning}
        onResetDrone={handleResetDrone}
        onSwapBattery={handleSwapBattery}
        onClearStall={handleClearStall}
        onResetScore={handleResetScore}
      />

      {/* Official Drone Soccer History, Specs, Rules & Penalties Modal */}
      <RulesModal
        open={rulesOpen}
        onClose={() => setRulesOpen(false)}
        onStartPenaltyDrill={handleStartPenaltyDrill}
      />

      {/* WebGL Context Lost Fallback Overlay */}
      {contextLost && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#090C12]/95 p-6 text-center">
          <div className="max-w-md border border-slate-700 bg-[#0d121b] p-6">
            <h2 className="text-base font-semibold text-slate-100">3D 繪圖環境暫時中斷</h2>
            <p className="mt-2 text-xs text-slate-400">
              WebGL 內容已遺失，系統正在嘗試自動恢復。若畫面未自動復原，請重新整理頁面。
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
