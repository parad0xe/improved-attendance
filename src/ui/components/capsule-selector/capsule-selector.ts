import { formatMinutes } from "../../../lib/time"
import type { AttendanceCapsule } from "../../../models/attendance"
import type { MonthPlan } from "../../../models/month-plan/month-plan"
import CAPSULE_SELECTOR_STYLE from "./capsule-selector.css"

/** The selector of the capsules left to use, to plan in a month. */
export class CapsuleSelectorElement extends HTMLElement {
    #shadow: ShadowRoot

    #plan: MonthPlan | null
    #availableCapsules: AttendanceCapsule[]

    #gridElement: Element | null

    constructor() {
        super()
        this.#shadow = this.attachShadow({ mode: "open" })

        this.#plan = null
        this.#availableCapsules = []

        this.#gridElement = null
    }

    // noinspection JSUnusedGlobalSymbols
    connectedCallback(): void {
        this.#shadow.innerHTML = `
            <div class="grid"></div>
        `
        const styleElement = document.createElement("style")
        styleElement.textContent = CAPSULE_SELECTOR_STYLE
        this.#shadow.prepend(styleElement)

        this.#gridElement = this.#shadow.querySelector(".grid")

        this.draw()
    }

    /**
     * Renders the capsules left to use, and the planned ones of `plan`.
     * @param plan - the plan of the month
     * @param availableCapsules - the capsules left to use
     */
    render(plan: MonthPlan, availableCapsules: AttendanceCapsule[]): void {
        this.#plan = plan
        this.#availableCapsules = availableCapsules

        this.draw()
    }

    /** Draws the capsules. */
    private draw(): void {
        if (!this.#plan || !this.#gridElement) {
            return
        }

        this.#gridElement.replaceChildren()
        for (const [index, capsule] of this.#availableCapsules.entries()) {
            const rank = this.#availableCapsules.slice(0, index).filter(({ valueMinutes }) => valueMinutes === capsule.valueMinutes).length
            this.#gridElement.append(this.createCapsuleElement(this.#plan, capsule, rank))
        }
    }

    /**
     * Creates the element of `capsule`, planned when its rank is lower than the number of planned capsules of its value.
     * @param plan - the plan of the month
     * @param capsule - a capsule left to use
     * @param rank - the rank of the capsule among the capsules left to use of its value, from 0
     */
    private createCapsuleElement(plan: MonthPlan, capsule: AttendanceCapsule, rank: number): HTMLButtonElement {
        const plannedCount = plan.countPlannedCapsules(capsule.valueMinutes)
        const isPlanned = rank < plannedCount

        const capsuleElement = document.createElement("button")
        capsuleElement.type = "button"
        capsuleElement.classList.add("capsule")
        capsuleElement.classList.toggle("planned", isPlanned)
        capsuleElement.setAttribute("aria-pressed", String(isPlanned))
        capsuleElement.textContent = formatMinutes(capsule.valueMinutes)

        capsuleElement.addEventListener("click", () => {
            plan.setPlannedCapsules(capsule.valueMinutes, isPlanned ? plannedCount - 1 : plannedCount + 1)
            this.dispatchEvent(new Event("change"))
            this.draw()
        })

        return capsuleElement
    }
}

customElements.define("improved-attendance-capsule-selector", CapsuleSelectorElement)

declare global {
    // noinspection JSUnusedGlobalSymbols
    interface HTMLElementTagNameMap {
        "improved-attendance-capsule-selector": CapsuleSelectorElement
    }
}
