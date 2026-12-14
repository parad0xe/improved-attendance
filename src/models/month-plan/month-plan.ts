import { WORKDAY_MINUTES } from "../../constants"
import { getDaysInMonth } from "../../lib/time"
import { getSchoolToday, type Attendance, type AttendanceCapsule } from "../attendance"
import { PlannedDay } from "./planned-day"

const PLAN_STORAGE_KEY = "improved-attendance-plan"

interface PlanSync {
    /** The capsules left to use. */
    availableCapsules: AttendanceCapsule[]
    /** The time to log in the month. */
    monthGoalMinutes: number
}

interface SerializedPlannedDay {
    isOff: boolean
    plannedMinutes: number
    isManual: boolean
}

interface SerializedCapsule {
    valueMinutes: number
    /** The moment the capsule expires, in ISO format. */
    expiredAt: string
}

interface SerializedPlanSync {
    availableCapsules: SerializedCapsule[]
    monthGoalMinutes: number
}

interface SerializedMonthPlan {
    dailyMinutes: number
    /** The days of the plan, from day 1. */
    plannedDays: SerializedPlannedDay[]
    /** The values of the planned capsules. */
    capsules?: number[]
    lastSync?: SerializedPlanSync | null
}

interface MonthPlanOptions {
    /** The year of the month. */
    year: number
    /** The month, 0 for January. */
    monthIndex: number
    /** The default time planned on each day. */
    dailyMinutes: number
    /** The days of the plan, by day from 1. */
    plannedDays: Map<number, PlannedDay>
    /** The values of the capsules planned to be used this month, from the lowest. */
    capsules: number[]
    /** The last sync of the plan. */
    lastSync: PlanSync | null
}

export interface MonthTime {
    /** The time logged in the month, without the running session. */
    loggedMonthMinutes: number
    /** The time to log in the month. */
    monthGoalMinutes: number
    /** The time of the running session. */
    runningSessionMinutes: number
    /** The time logged today, with the running session. */
    loggedTodayMinutes: number
    /** Whether a session is running. */
    isSessionRunning: boolean
}

/** The plan of a month. */
export class MonthPlan {
    year: number
    monthIndex: number
    dailyMinutes: number
    plannedDays: Map<number, PlannedDay>
    capsules: number[]
    lastSync: PlanSync | null

    /** Creates the plan of a month. */
    constructor({ year, monthIndex, dailyMinutes, plannedDays, capsules, lastSync }: MonthPlanOptions) {
        this.year = year
        this.monthIndex = monthIndex
        this.dailyMinutes = dailyMinutes
        this.plannedDays = plannedDays
        this.capsules = capsules
        this.lastSync = lastSync
    }

    /**
     * Returns the storage key of the plan of the month.
     * @param year - the year of the month
     * @param monthIndex - 0 for January
     */
    static getStorageKey(year: number, monthIndex: number): string {
        return `${PLAN_STORAGE_KEY}-${year}-${String(monthIndex + 1).padStart(2, "0")}`
    }

    /**
     * Loads the plan of the month of `attendance`.
     * @param attendance - the attendance of the month
     */
    static load(attendance: Attendance): MonthPlan {
        const { year, monthIndex } = attendance.calendar
        const daysInMonth = getDaysInMonth(year, monthIndex)
        const dayMarks = attendance.getDayMarks()
        const createPlannedDay = (day: number, { isOff, plannedMinutes, isManual }: SerializedPlannedDay) => new PlannedDay({
            date: new Date(year, monthIndex, day),
            mark: dayMarks.get(day) ?? null,
            maxOpenMinutes: attendance.getOpenMinutes(new Date(year, monthIndex, day)),
            isOff,
            plannedMinutes,
            isManual,
        })

        try {
            const serializedPlanJSON = localStorage.getItem(MonthPlan.getStorageKey(year, monthIndex))
            if (serializedPlanJSON !== null) {
                const { plannedDays, dailyMinutes, capsules = [], lastSync = null }: SerializedMonthPlan = JSON.parse(serializedPlanJSON)
                const isValidDays = Array.isArray(plannedDays) && plannedDays.length === daysInMonth
                    && plannedDays.every(({ isOff, plannedMinutes, isManual }) => typeof isOff === "boolean"
                        && Number.isFinite(plannedMinutes) && plannedMinutes >= 0 && typeof isManual === "boolean")
                const isValidCapsules = Array.isArray(capsules)
                    && capsules.every((valueMinutes) => Number.isInteger(valueMinutes) && valueMinutes >= 0)
                const isValidSync = lastSync !== null && Number.isFinite(lastSync.monthGoalMinutes) && Array.isArray(lastSync.availableCapsules)
                    && lastSync.availableCapsules.every(({ valueMinutes, expiredAt }) => Number.isInteger(valueMinutes) && valueMinutes >= 0
                        && typeof expiredAt === "string" && !Number.isNaN(Date.parse(expiredAt)))
                if (isValidDays && Number.isFinite(dailyMinutes) && dailyMinutes >= 0) {
                    return new MonthPlan({
                        year,
                        monthIndex,
                        dailyMinutes,
                        plannedDays: new Map(plannedDays.map((plannedDay, index) => [index + 1, createPlannedDay(index + 1, plannedDay)])),
                        capsules: isValidCapsules ? capsules : [],
                        lastSync: isValidSync ? {
                            availableCapsules: lastSync.availableCapsules.map(({ valueMinutes, expiredAt }) => ({ valueMinutes, expiredAt: new Date(expiredAt) })),
                            monthGoalMinutes: lastSync.monthGoalMinutes,
                        } : null,
                    })
                }
            }
        } catch {
            // The storage can be unavailable, or the saved plan unreadable.
        }

        const plannedDays = new Map<number, PlannedDay>()
        for (let day = 1; day <= daysInMonth; day++) {
            const isOff = !attendance.isOpenWorkday(new Date(year, monthIndex, day))
            plannedDays.set(day, createPlannedDay(day, { isOff, plannedMinutes: WORKDAY_MINUTES, isManual: false }))
        }

        return new MonthPlan({ year, monthIndex, dailyMinutes: WORKDAY_MINUTES, plannedDays, capsules: [], lastSync: null })
    }

    /** Saves the plan of the month. */
    save(): void {
        const serializedPlan: SerializedMonthPlan = {
            dailyMinutes: this.dailyMinutes,
            plannedDays: [...this.plannedDays.values()].map(({ isOff, plannedMinutes, isManual }) => ({ isOff, plannedMinutes, isManual })),
            capsules: this.capsules,
            lastSync: this.lastSync && {
                availableCapsules: this.lastSync.availableCapsules.map(({ valueMinutes, expiredAt }) => ({ valueMinutes, expiredAt: expiredAt.toISOString() })),
                monthGoalMinutes: this.lastSync.monthGoalMinutes,
            },
        }

        try {
            localStorage.setItem(MonthPlan.getStorageKey(this.year, this.monthIndex), JSON.stringify(serializedPlan))
        } catch {
            // The storage can be unavailable.
        }
    }

    /**
     * Returns the day of the plan of `day`.
     * @param day - the day of the month, from 1
     */
    getPlannedDay(day: number): PlannedDay | undefined {
        return this.plannedDays.get(day)
    }

    /**
     * Returns whether time is planned on the day of `now`.
     * @param now - the current date
     */
    hasPlannedTime(now = getSchoolToday()): boolean {
        return this.isCurrentMonth(now) && this.getPlannedDay(now.getDate())?.hasPlannedTime() === true
    }

    /**
     * Returns the days with planned time after `now`.
     * @param now - the current date
     */
    private getRemainingDays(now: Date): PlannedDay[] {
        return [...this.plannedDays.values()].filter((plannedDay) => plannedDay.hasPlannedTime() && plannedDay.date > now)
    }

    /**
     * Returns the number of days with planned time from the day of `now`.
     * @param now - the current date
     */
    countPlannedDaysFromToday(now = getSchoolToday()): number {
        return this.getRemainingDays(now).length + (this.hasPlannedTime(now) ? 1 : 0)
    }

    /**
     * Returns the time planned after `now`.
     * @param now - the current date
     */
    getRemainingPlannedMinutes(now = getSchoolToday()): number {
        return this.getRemainingDays(now).reduce((minutes, plannedDay) => minutes + plannedDay.plannedMinutes, 0)
    }

    /**
     * Returns whether the plan is for the month of `now`.
     * @param now - the current date
     */
    isCurrentMonth(now = getSchoolToday()): boolean {
        return this.year === now.getFullYear() && this.monthIndex === now.getMonth()
    }

    /**
     * Returns whether the plan is for a month before the month of `now`.
     * @param now - the current date
     */
    isPastMonth(now = getSchoolToday()): boolean {
        return this.year < now.getFullYear() || (this.year === now.getFullYear() && this.monthIndex < now.getMonth())
    }

    /**
     * Returns the time to have logged at the start and at the end of the day of `now`, in minutes.
     * @param monthGoalMinutes - the time to log in the month
     * @param now - the current date
     */
    getExpectedRange(monthGoalMinutes: number, now = getSchoolToday()): { start: number, end: number } {
        const end = this.getGoalMinutes(monthGoalMinutes, now) - this.getRemainingPlannedMinutes(now)
        const start = this.hasPlannedTime(now) ? end - (this.getPlannedDay(now.getDate())?.plannedMinutes ?? 0) : end
        return { start, end }
    }

    /**
     * Returns the default time to plan `minutes` on `plannedDays`.
     * @param minutes - the time to plan
     * @param plannedDays - the days of the plan
     */
    private getDailyMinutesToPlan(minutes: number, plannedDays: PlannedDay[]): number {
        const maxOpenMinutes = plannedDays.map((plannedDay) => plannedDay.maxOpenMinutes).sort((a, b) => a - b)
        let remainingMinutes = minutes
        for (const [index, dayMaxMinutes] of maxOpenMinutes.entries()) {
            const sharedMinutes = remainingMinutes / (maxOpenMinutes.length - index)
            if (sharedMinutes <= dayMaxMinutes) { return sharedMinutes }
            remainingMinutes -= dayMaxMinutes
        }
        return maxOpenMinutes.at(-1) ?? Infinity
    }

    /**
     * Returns the time to log on each day with planned time to reach the goal.
     * @param time - the times of the month
     * @param now - the current date
     */
    getRecommendedDailyMinutes(time: MonthTime, now = getSchoolToday()): number | null {
        const goalMinutes = this.getGoalMinutes(time.monthGoalMinutes, now)
        const loggedMinutes = time.loggedMonthMinutes + time.runningSessionMinutes
        const remainingDays = this.getRemainingDays(now)
        const manualMinutes = remainingDays
            .filter((plannedDay) => plannedDay.isManual)
            .reduce((minutes, plannedDay) => minutes + plannedDay.plannedMinutes, 0)
        const dailyTimeDays = remainingDays.filter((plannedDay) => !plannedDay.isManual)
        const today = this.hasPlannedTime(now) ? this.getPlannedDay(now.getDate()) ?? null : null

        if (dailyTimeDays.length === 0 && (today === null || today.isManual)) { return null }
        if (loggedMinutes >= goalMinutes) { return 0 }

        const afterTodayMinutes = this.getDailyMinutesToPlan(goalMinutes - manualMinutes - loggedMinutes, dailyTimeDays)
        if (today === null) { return Math.ceil(Math.max(0, afterTodayMinutes)) }

        const loggedBeforeTodayMinutes = loggedMinutes - time.loggedTodayMinutes
        const withTodayMinutes = today.isManual
            ? this.getDailyMinutesToPlan(goalMinutes - manualMinutes - loggedBeforeTodayMinutes - today.plannedMinutes, dailyTimeDays)
            : this.getDailyMinutesToPlan(goalMinutes - manualMinutes - loggedBeforeTodayMinutes, [...dailyTimeDays, today])
        return Math.ceil(Math.max(0, Math.min(withTodayMinutes, afterTodayMinutes)))
    }

    /**
     * Returns the time to have logged by the end of the day of `now`.
     * @param monthGoalMinutes - the time to log in the month
     * @param now - the current date
     */
    getExpectedMinutes(monthGoalMinutes: number, now = getSchoolToday()): number {
        return this.getExpectedRange(monthGoalMinutes, now).end
    }

    /**
     * Returns the time to log in the month with the planned capsules.
     * @param monthGoalMinutes - the time to log in the month
     * @param now - the current date
     */
    getGoalMinutes(monthGoalMinutes: number, now = getSchoolToday()): number {
        if (!this.isCurrentMonth(now)) { return monthGoalMinutes }
        return monthGoalMinutes - this.getCapsulesMinutes()
    }

    /** Returns the time the planned capsules are worth. */
    getCapsulesMinutes(): number {
        return this.capsules.reduce((minutes, valueMinutes) => minutes + valueMinutes, 0)
    }

    /**
     * Returns the planned time left to log today.
     * @param time - the times of the month
     * @param now - the current date
     */
    getRemainingTodayMinutes(time: MonthTime, now = getSchoolToday()): number {
        if (!this.hasPlannedTime(now)) { return 0 }
        return Math.max(0, (this.getPlannedDay(now.getDate())?.plannedMinutes ?? 0) - time.loggedTodayMinutes)
    }

    /**
     * Returns the time logged by the end of the month when the plan is followed.
     * @param time - the times of the month
     * @param now - the current date
     */
    getProjectedMinutes(time: MonthTime, now = getSchoolToday()): number {
        const loggedTotalMinutes = time.loggedMonthMinutes + time.runningSessionMinutes
        return loggedTotalMinutes + this.getRemainingTodayMinutes(time, now) + this.getRemainingPlannedMinutes(now)
    }

    /**
     * Removes the capsules used since the last sync from the planned ones of their value, keeps no more planned
     * capsules of a value than the capsules left to use, and keeps `planSync` as the last sync.
     * @param planSync - the new sync of the plan
     */
    sync(planSync: PlanSync): void {
        const now = new Date()
        const unexpiredCapsules = this.lastSync?.availableCapsules.filter(({ expiredAt }) => expiredAt > now) ?? []

        for (const valueMinutes of new Set(this.capsules)) {
            const hasValue = (capsule: AttendanceCapsule) => capsule.valueMinutes === valueMinutes
            const availableCount = planSync.availableCapsules.filter(hasValue).length
            const usedCount = Math.max(0, unexpiredCapsules.filter(hasValue).length - availableCount)
            this.setPlannedCapsules(valueMinutes, Math.max(0, Math.min(this.countPlannedCapsules(valueMinutes) - usedCount, availableCount)))
        }
        this.lastSync = planSync
    }

    /**
     * Returns the number of planned capsules worth `valueMinutes`.
     * @param valueMinutes - the time a capsule is worth
     */
    countPlannedCapsules(valueMinutes: number): number {
        return this.capsules.filter((capsuleMinutes) => capsuleMinutes === valueMinutes).length
    }

    /**
     * Sets the number of planned capsules worth `valueMinutes`.
     * @param valueMinutes - the time a capsule is worth
     * @param count - the number of planned capsules worth `valueMinutes`
     */
    setPlannedCapsules(valueMinutes: number, count: number): void {
        this.capsules = [
            ...this.capsules.filter((capsuleMinutes) => capsuleMinutes !== valueMinutes),
            ...new Array<number>(count).fill(valueMinutes),
        ].sort((a, b) => a - b)
    }

    /**
     * Makes `plannedDay` a day off, or a day with planned time, with the default time when it has none.
     * @param plannedDay - the day of the plan
     * @param isOff - whether the day is a day off
     */
    setDayOff(plannedDay: PlannedDay, isOff: boolean): void {
        plannedDay.isOff = isOff
        if (!isOff && plannedDay.plannedMinutes === 0) {
            plannedDay.plannedMinutes = this.dailyMinutes
            plannedDay.isManual = false
        }
    }

    /**
     * Sets the time planned on `plannedDay`, and keeps it when it differs from the default time.
     * @param plannedDay - the day of the plan
     * @param plannedMinutes - the time planned on the day
     */
    setPlannedMinutes(plannedDay: PlannedDay, plannedMinutes: number): void {
        plannedDay.plannedMinutes = plannedMinutes
        plannedDay.isManual = plannedDay.plannedMinutes !== Math.min(this.dailyMinutes, plannedDay.maxOpenMinutes)
    }

    /**
     * Keeps the time of `plannedDay` when the default time changes, or sets it back to the default time.
     * @param plannedDay - the day of the plan
     * @param isManual - whether the time of the day is kept
     */
    setManual(plannedDay: PlannedDay, isManual: boolean): void {
        plannedDay.isManual = isManual
        if (!isManual) {
            plannedDay.plannedMinutes = this.dailyMinutes
        }
    }

    /**
     * Sets the default time planned on each day, and the time of the days that are not manual.
     * @param dailyMinutes - the default time planned on each day
     */
    setDailyMinutes(dailyMinutes: number): void {
        this.dailyMinutes = dailyMinutes
        for (const plannedDay of this.plannedDays.values()) {
            if (!plannedDay.isManual) {
                plannedDay.plannedMinutes = dailyMinutes
            }
        }
    }
}
