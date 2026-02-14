/**
 * Autonomous 适配器
 * 后台自主运行，支持定时触发和事件驱动
 */
import { BaseAdapter } from './base.adapter';
import type {
  AutonomousAdapterConfig,
  RenderData,
  AgentState,
  ExecutionResult,
} from '../types';

export class AutonomousAdapter extends BaseAdapter {
  type = 'autonomous' as const;
  private executionHistory: ExecutionResult[] = [];
  private scheduleTimer: ReturnType<typeof setInterval> | null = null;

  initialize(config: AutonomousAdapterConfig): void {
    this.config = config;
    if (config.schedule) {
      this.startSchedule(config.schedule);
    }
  }

  render(data: RenderData): void {
    this.currentState = data.state;
  }

  updateState(state: AgentState): void {
    this.currentState = state;
  }

  getExecutionHistory(): ExecutionResult[] {
    return this.executionHistory;
  }

  clearHistory(): void {
    this.executionHistory = [];
  }

  private startSchedule(schedule: string): void {
    const interval = this.parseSchedule(schedule);
    if (interval > 0) {
      this.scheduleTimer = setInterval(() => {
        this.trigger();
      }, interval);
    }
  }

  private stopSchedule(): void {
    if (this.scheduleTimer) {
      clearInterval(this.scheduleTimer);
      this.scheduleTimer = null;
    }
  }

  private parseSchedule(schedule: string): number {
    const match = schedule.match(/^(\d+)(s|m|h|d)$/);
    if (!match) return 0;

    const value = parseInt(match[1], 10);
    const unit = match[2];

    switch (unit) {
      case 's':
        return value * 1000;
      case 'm':
        return value * 60 * 1000;
      case 'h':
        return value * 60 * 60 * 1000;
      case 'd':
        return value * 24 * 60 * 60 * 1000;
      default:
        return 0;
    }
  }

  trigger(): void {
    this.emitInput({ content: '__autonomous_trigger__' });
  }

  destroy(): void {
    super.destroy();
    this.stopSchedule();
    this.executionHistory = [];
  }
}

export default AutonomousAdapter;
