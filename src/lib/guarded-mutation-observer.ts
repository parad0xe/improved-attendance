import type { Labels } from "../labels"
import { logError } from "./log"

/** The number of calls in a window from which the callback is considered to loop. */
const LOOP_CALL_LIMIT = 300
const LOOP_WINDOW_MILLISECONDS = 1000

/** A `MutationObserver` that stops once its callback is called in a loop. */
export class GuardedMutationObserver extends MutationObserver {
    /**
     * Creates the observer.
     * @param callback - called with the mutations
     * @param onLoop - called once the observer stops because of a loop
     */
    constructor(callback: MutationCallback, onLoop: () => void) {
        let windowTimestamp = 0
        let windowCalls = 0

        super((mutations, observer) => {
            const now = Date.now()
            if (now - windowTimestamp >= LOOP_WINDOW_MILLISECONDS) {
                windowTimestamp = now
                windowCalls = 0
            }

            windowCalls++
            if (windowCalls > LOOP_CALL_LIMIT) {
                observer.disconnect()
                onLoop()
                return
            }

            callback(mutations, observer)
        })
    }
}

/**
 * Calls `onChange` on each change inside `element`, until the changes loop.
 * @param element - the element to watch
 * @param onChange - called after each change inside the element
 * @param labels - the labels in the language of the site
 */
export function watch(element: Element, onChange: () => void, labels: Labels): void {
    new GuardedMutationObserver(onChange, () => {
        logError(labels.ERROR_MUTATION_LOOP)
    }).observe(element, { childList: true, subtree: true })
}
