import type { AttendanceCapsule } from "../attendance"

/** The capsules planned to be used in a month, by value. */
export class PlannedCapsules {
    /** The values of the planned capsules, from the lowest. */
    values: number[]

    /**
     * Creates the planned capsules.
     * @param values - the values of the planned capsules, from the lowest
     */
    constructor(values: number[]) {
        this.values = values
    }

    /** The number of planned capsules. */
    get length(): number {
        return this.values.length
    }

    /** Returns the time the planned capsules are worth. */
    getMinutes(): number {
        return this.values.reduce((minutes, valueMinutes) => minutes + valueMinutes, 0)
    }

    /**
     * Returns the number of planned capsules worth `valueMinutes`.
     * @param valueMinutes - the time a capsule is worth
     */
    count(valueMinutes: number): number {
        return this.values.filter((capsuleMinutes) => capsuleMinutes === valueMinutes).length
    }

    /**
     * Sets the number of planned capsules worth `valueMinutes`.
     * @param valueMinutes - the time a capsule is worth
     * @param count - the number of planned capsules worth `valueMinutes`
     */
    set(valueMinutes: number, count: number): void {
        this.values = [
            ...this.values.filter((capsuleMinutes) => capsuleMinutes !== valueMinutes),
            ...new Array<number>(count).fill(valueMinutes),
        ].sort((a, b) => a - b)
    }

    /**
     * Removes the capsules used since the last sync from the planned ones of their value, and keeps no more planned
     * capsules of a value than the capsules left to use.
     * @param lastAvailableCapsules - the capsules left to use at the last sync
     * @param availableCapsules - the capsules left to use
     */
    removeUsed(lastAvailableCapsules: AttendanceCapsule[], availableCapsules: AttendanceCapsule[]): void {
        const now = new Date()
        const unexpiredCapsules = lastAvailableCapsules.filter(({ expiredAt }) => expiredAt > now)

        for (const valueMinutes of new Set(this.values)) {
            const hasValue = (capsule: AttendanceCapsule) => capsule.valueMinutes === valueMinutes
            const availableCount = availableCapsules.filter(hasValue).length
            const usedCount = Math.max(0, unexpiredCapsules.filter(hasValue).length - availableCount)
            this.set(valueMinutes, Math.max(0, Math.min(this.count(valueMinutes) - usedCount, availableCount)))
        }
    }
}
