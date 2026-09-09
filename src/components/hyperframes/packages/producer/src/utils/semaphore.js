/**
 * Simple async semaphore for limiting concurrent operations.
 */
export class Semaphore {
    maxConcurrent;
    queue = [];
    active = 0;
    constructor(maxConcurrent) {
        this.maxConcurrent = maxConcurrent;
    }
    async acquire() {
        if (this.active < this.maxConcurrent) {
            this.active++;
            return () => this.release();
        }
        return new Promise((resolve) => {
            this.queue.push(() => {
                this.active++;
                resolve(() => this.release());
            });
        });
    }
    release() {
        this.active--;
        const next = this.queue.shift();
        if (next)
            next();
    }
    /** Current number of active slots. */
    get activeCount() {
        return this.active;
    }
    /** Number of waiters in the queue. */
    get waitingCount() {
        return this.queue.length;
    }
}
