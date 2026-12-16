/**
 * Run Summary panel renderer.
 * Explicitly distinguishes simulated counts from unknown real token/cost telemetry.
 */

export class SummaryView {
  /**
   * @param {{
   *   modeBadgeEl: HTMLElement,
   *   deliveredEl: HTMLElement,
   *   inTransitEl: HTMLElement,
   *   deniedEl: HTMLElement,
   *   reusedEl: HTMLElement,
   *   tasksCompletedEl: HTMLElement,
   *   activeAgentsEl: HTMLElement,
   *   tokensCostEl: HTMLElement,
   *   progressBarEl: HTMLElement,
   *   progressTextEl: HTMLElement,
   * }} refs
   */
  constructor(refs) {
    this._refs = refs;
  }

  render(snapshot) {
    const m = snapshot.metrics;
    this._refs.modeBadgeEl.textContent = m.simulated ? "Simulated" : "Live";
    this._refs.deliveredEl.textContent = String(m.delivered);
    this._refs.inTransitEl.textContent = String(m.inTransit);
    if (this._refs.pendingMessagesEl) {
      this._refs.pendingMessagesEl.textContent = String(m.pendingMessages || 0);
    }
    this._refs.deniedEl.textContent = String(m.denied);
    this._refs.reusedEl.textContent = String(m.reused);
    this._refs.tasksCompletedEl.textContent = `${m.tasksCompleted} / ${m.tasksTotal}`;
    if (this._refs.blockedTasksEl) {
      this._refs.blockedTasksEl.textContent = String(m.blockedTasks || 0);
    }
    this._refs.activeAgentsEl.textContent = String(m.activeAgents);
    if (this._refs.pausedStoppedAgentsEl) {
      this._refs.pausedStoppedAgentsEl.textContent = `${m.pausedAgents || 0} / ${m.stoppedAgents || 0}`;
    }

    if (m.inputTokens !== null && m.outputTokens !== null) {
      const totalTokens = m.inputTokens + m.outputTokens;
      const costPart =
        m.costUsd !== null ? ` / $${m.costUsd.toFixed(4)}` : " / Unknown";
      this._refs.tokensCostEl.textContent = `${totalTokens} tok${costPart}`;
    } else {
      this._refs.tokensCostEl.textContent = "Unknown";
    }

    const total = Math.max(1, snapshot.totalScenarioEvents);
    const completed = Math.min(total, snapshot.completedScenarioEvents);
    const pct = Math.round((completed / total) * 100);
    this._refs.progressBarEl.style.width = `${pct}%`;
    this._refs.progressTextEl.textContent = `${completed} / ${snapshot.totalScenarioEvents} events · Wave ${snapshot.currentWave} / ${snapshot.totalWaves}`;
  }
}
