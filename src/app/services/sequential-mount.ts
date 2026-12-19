// Serializes async component mounting for a single host element so overlapping
// lazy imports never leave duplicate live Svelte instances mounted.
export interface SequencedMountTask<C> {
  load: () => Promise<C>;
  mount: (component: C, target: HTMLElement) => unknown;
  unmount: (instance: unknown) => void;
  prepare?: (target: HTMLElement) => void;
  onError?: (error: unknown, hasActive: boolean) => void;
}

export interface SerializedMounter {
  run<C>(task: SequencedMountTask<C>, target: HTMLElement): Promise<void>;
  unmount(): void;
  hasActive(): boolean;
}

export function createSerializedMounter(): SerializedMounter {
  let active: unknown = null;
  let activeUnmount: ((instance: unknown) => void) | null = null;
  let generation = 0;

  const report = <C>(task: SequencedMountTask<C>, error: unknown): void => {
    try {
      task.onError?.(error, active !== null);
    } catch {
      /* never reject caller during error reporting */
    }
  };

  return {
    async run<C>(task: SequencedMountTask<C>, target: HTMLElement): Promise<void> {
      const current = ++generation;
      let component: C;
      try {
        component = await task.load();
      } catch (error) {
        if (current === generation) report(task, error);
        return;
      }
      if (current !== generation) return;

      if (active !== null) {
        try {
          activeUnmount?.(active);
        } catch {
          /* already detached */
        }
        active = null;
        activeUnmount = null;
      }

      try {
        task.prepare?.(target);
        active = task.mount(component, target);
        activeUnmount = task.unmount;
      } catch (error) {
        active = null;
        activeUnmount = null;
        report(task, error);
      }
    },

    unmount(): void {
      generation++;
      if (active !== null) {
        try {
          activeUnmount?.(active);
        } catch {
          /* ignore */
        }
      }
      active = null;
      activeUnmount = null;
    },

    hasActive(): boolean {
      return active !== null;
    },
  };
}
