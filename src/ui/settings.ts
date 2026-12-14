import type { Labels } from "../labels"
import { watch } from "../lib/guarded-mutation-observer"
import type { Attendance, AttendanceCapsule } from "../models/attendance"
import type { MonthPlan, MonthTime } from "../models/month-plan/month-plan"
import type { CalendarElement } from "./components/calendar/calendar"
import "./components/calendar/calendar"
import type { CapsuleSelectorElement } from "./components/capsule-selector/capsule-selector"
import "./components/capsule-selector/capsule-selector"
import type {
    RecommendedDailyTimeElement
} from "./components/recommended-daily-time/recommended-daily-time"
import "./components/recommended-daily-time/recommended-daily-time"
import "./components/time-input/time-input"

const SELECTORS = {
    sidebarContent: "[data-slot='sidebar-content']",
}

interface SettingsOptions {
    /** The language, such as "fr". */
    lang: string
    /** The labels in the language of the site. */
    labels: Labels
    /** The row of the theme switch. */
    themeSwitchElement: HTMLElement
}

interface SettingsRenderOptions {
    /** The plan of the month. */
    plan: MonthPlan
    /** The attendance of the month. */
    attendance: Attendance
    /** Called after each change of the plan. */
    onChange: () => void
}

/** Renders the settings block. */
export class Settings {
    private readonly lang: string
    private readonly labels: Labels

    private readonly themeSwitchElement: HTMLElement
    /** The container of the capsules left to use. */
    private capsuleContainerElement: HTMLElement | null
    /** The selector of the capsules left to use. */
    private capsuleSelectorElement: CapsuleSelectorElement | null
    /** The number of days with planned time. */
    private plannedDaysElement: HTMLElement | null
    /** The time to log on each planned day to reach the goal. */
    private recommendedDailyTimeElement: RecommendedDailyTimeElement | null
    /** The settings of the plan of the month. */
    private settingsContainerElement: HTMLElement | null

    readonly rootElement: HTMLElement

    /** Creates the settings block. */
    constructor({ lang, labels, themeSwitchElement }: SettingsOptions) {
        this.lang = lang
        this.labels = labels

        this.themeSwitchElement = themeSwitchElement
        this.capsuleContainerElement = null
        this.capsuleSelectorElement = null
        this.plannedDaysElement = null
        this.recommendedDailyTimeElement = null
        this.settingsContainerElement = null

        this.rootElement = document.createElement("section")
        this.rootElement.className = "improved-attendance-settings"
    }

    /** Adds the block to the bottom of the sidebar, and keeps it there. */
    mount(): void {
        const footerContainerElement = document.createElement("div")
        footerContainerElement.className = "improved-attendance-settings-footer-container"
        this.rootElement.append(footerContainerElement)

        footerContainerElement.append(this.themeSwitchElement)

        const creditElement = document.createElement("a")
        creditElement.className = "improved-attendance-settings-credit"
        creditElement.href = "https://github.com/parad0xe"
        creditElement.target = "_blank"
        creditElement.rel = "noopener noreferrer"
        creditElement.textContent = "@nlallema"
        footerContainerElement.append(creditElement)

        // The site can render the sidebar content again.
        const attach = () => {
            const sidebarContentElement = document.querySelector(SELECTORS.sidebarContent)
            if (sidebarContentElement && !sidebarContentElement.contains(this.rootElement)) {
                sidebarContentElement.append(this.rootElement)
            }
        }
        attach()
        watch(document.body, attach, this.labels)
    }

    /** Renders the plan of the month, and calls `onChange` after each change. */
    render(options: SettingsRenderOptions): void {
        this.settingsContainerElement?.remove()
        this.capsuleContainerElement = null
        this.capsuleSelectorElement = null
        this.plannedDaysElement = null

        const settingsContainerElement = document.createElement("div")
        settingsContainerElement.className = "improved-attendance-settings-container"

        const calendarElement = this.renderDays(settingsContainerElement, options)
        const paceContainerElement = this.renderPace(settingsContainerElement, calendarElement, options)
        if (options.plan.isCurrentMonth()) {
            this.renderCapsules(paceContainerElement, options)
        }

        this.settingsContainerElement = settingsContainerElement
        this.rootElement.prepend(settingsContainerElement)
    }

    /**
     * Renders the calendar of the days of the plan, with its help, and returns the calendar.
     * @param settingsContainerElement - the container of the settings
     * @param options - the plan and the attendance of the month, and the callback of each change
     */
    private renderDays(settingsContainerElement: HTMLElement, { plan, attendance, onChange }: SettingsRenderOptions): CalendarElement {
        const daysContainerElement = document.createElement("div")
        daysContainerElement.className = "improved-attendance-settings-days-container"
        settingsContainerElement.append(daysContainerElement)

        const daysHeaderElement = document.createElement("div")
        daysHeaderElement.className = "improved-attendance-settings-row"
        daysContainerElement.append(daysHeaderElement)

        const daysTitleElement = document.createElement("span")
        daysTitleElement.className = "improved-attendance-settings-title"
        daysTitleElement.textContent = this.labels.SETTINGS_DAYS
        daysHeaderElement.append(daysTitleElement)

        const daysHelpButtonElement = document.createElement("button")
        daysHelpButtonElement.type = "button"
        daysHelpButtonElement.className = "improved-attendance-settings-help"
        daysHelpButtonElement.textContent = "?"
        daysHelpButtonElement.title = this.labels.SETTINGS_DAYS_HELP
        daysHelpButtonElement.setAttribute("aria-label", this.labels.SETTINGS_DAYS_HELP)
        daysHelpButtonElement.setAttribute("aria-expanded", "false")
        daysHeaderElement.append(daysHelpButtonElement)

        const calendarElement = document.createElement("improved-attendance-calendar")
        calendarElement.lang = this.lang
        calendarElement.render(plan, attendance.getDayMarks())
        calendarElement.addEventListener("change", onChange)
        daysContainerElement.append(calendarElement)

        const daysHintElements = this.labels.CALENDAR_HINTS.map(({ key, action }) => {
            const hintElement = document.createElement("span")
            hintElement.className = "improved-attendance-settings-hint"
            hintElement.hidden = true
            daysContainerElement.append(hintElement)

            const keyElement = document.createElement("strong")
            keyElement.textContent = key
            hintElement.append(keyElement, ` ${action}`)
            return hintElement
        })
        daysHelpButtonElement.addEventListener("click", () => {
            for (const hintElement of daysHintElements) {
                hintElement.hidden = !hintElement.hidden
            }
            daysHelpButtonElement.setAttribute("aria-expanded", String(!daysHintElements[0].hidden))
        })

        return calendarElement
    }

    /**
     * Renders the pace of the plan, and returns its container.
     * @param settingsContainerElement - the container of the settings
     * @param calendarElement - the calendar to draw again when the time per day changes
     * @param options - the plan of the month, and the callback of each change
     */
    private renderPace(settingsContainerElement: HTMLElement, calendarElement: CalendarElement, { plan, onChange }: SettingsRenderOptions): HTMLElement {
        const paceContainerElement = document.createElement("div")
        paceContainerElement.className = "improved-attendance-settings-pace-container"
        settingsContainerElement.append(paceContainerElement)

        const paceHeaderElement = document.createElement("div")
        paceHeaderElement.className = "improved-attendance-settings-row"
        paceContainerElement.append(paceHeaderElement)

        const paceTitleElement = document.createElement("span")
        paceTitleElement.className = "improved-attendance-settings-title"
        paceTitleElement.textContent = this.labels.SETTINGS_PACE
        paceHeaderElement.append(paceTitleElement)

        if (!plan.isPastMonth()) {
            const plannedDaysElement = document.createElement("span")
            plannedDaysElement.className = "improved-attendance-settings-hint"
            this.plannedDaysElement = plannedDaysElement
            this.setPlannedDays(plan)
            paceHeaderElement.append(plannedDaysElement)
        }

        const dailyTimeColumnElement = document.createElement("div")
        dailyTimeColumnElement.className = "improved-attendance-settings-column"
        dailyTimeColumnElement.textContent = this.labels.SETTINGS_DAILY_TIME
        paceContainerElement.append(dailyTimeColumnElement)

        const setDailyMinutes = (dailyMinutes: number) => {
            plan.setDailyMinutes(dailyMinutes)
            onChange()
            calendarElement.draw()
        }

        const timeInputElement = document.createElement("improved-attendance-time-input")
        timeInputElement.render(plan.dailyMinutes, setDailyMinutes)
        dailyTimeColumnElement.append(timeInputElement)

        const recommendedDailyTimeElement = document.createElement("improved-attendance-recommended-daily-time")
        recommendedDailyTimeElement.lang = this.lang
        recommendedDailyTimeElement.addEventListener("apply", () => {
            const { dailyMinutes } = recommendedDailyTimeElement
            if (dailyMinutes === null) { return }
            timeInputElement.render(dailyMinutes, setDailyMinutes)
            setDailyMinutes(dailyMinutes)
        })
        this.recommendedDailyTimeElement = recommendedDailyTimeElement
        dailyTimeColumnElement.append(recommendedDailyTimeElement)

        return paceContainerElement
    }

    /**
     * Renders the selector of the capsules left to use.
     * @param paceContainerElement - the container of the pace
     * @param options - the plan and the attendance of the month, and the callback of each change
     */
    private renderCapsules(paceContainerElement: HTMLElement, { plan, attendance, onChange }: SettingsRenderOptions): void {
        const capsuleContainerElement = document.createElement("div")
        capsuleContainerElement.className = "improved-attendance-settings-column"
        capsuleContainerElement.textContent = this.labels.SETTINGS_CAPSULES_TO_USE
        this.capsuleContainerElement = capsuleContainerElement
        paceContainerElement.append(capsuleContainerElement)

        const capsuleSelectorElement = document.createElement("improved-attendance-capsule-selector")
        capsuleSelectorElement.addEventListener("change", onChange)
        this.capsuleSelectorElement = capsuleSelectorElement
        this.setCapsules(plan, attendance.availableCapsules)
        capsuleContainerElement.append(capsuleSelectorElement)
    }

    /**
     * Renders the capsules left to use, and the planned ones of `plan`.
     * @param plan - the plan of the month
     * @param availableCapsules - the capsules left to use
     */
    setCapsules(plan: MonthPlan, availableCapsules: AttendanceCapsule[]): void {
        if (!this.capsuleContainerElement || !this.capsuleSelectorElement) { return }
        this.capsuleContainerElement.hidden = availableCapsules.length === 0
        this.capsuleSelectorElement.render(plan, availableCapsules)
    }

    /**
     * Renders the number of days with planned time of `plan`.
     * @param plan - the plan of the month
     */
    setPlannedDays(plan: MonthPlan): void {
        if (!this.plannedDaysElement) { return }
        this.plannedDaysElement.textContent = this.labels.SETTINGS_PLANNED_DAYS(plan.countPlannedDaysFromToday())
    }

    /**
     * Renders the time to log on each planned day to reach the goal.
     * @param plan - the plan of the month
     * @param time - the times of the month
     */
    setRecommendedDailyTime(plan: MonthPlan, time: MonthTime): void {
        this.recommendedDailyTimeElement?.render(plan, time)
    }
}
