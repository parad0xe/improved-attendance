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
        for (const capsule of this.#availableCapsules) {
            this.#gridElement.append(this.createCapsuleElement(this.#plan, capsule))
        }
    }

    /**
     * Creates the element of `capsule`.
     * @param plan - the plan of the month
     * @param capsule - a capsule left to use
     */
    private createCapsuleElement(plan: MonthPlan, capsule: AttendanceCapsule): HTMLButtonElement {
        const isPlanned = plan.isCapsulePlanned(capsule)

        const capsuleElement = document.createElement("button")
        capsuleElement.type = "button"
        capsuleElement.classList.add("capsule")
        capsuleElement.classList.toggle("planned", isPlanned)
        capsuleElement.setAttribute("aria-pressed", String(isPlanned))
        capsuleElement.textContent = formatMinutes(capsule.valueMinutes)

        capsuleElement.addEventListener("click", () => {
            plan.setCapsulePlanned(capsule, !isPlanned)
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
