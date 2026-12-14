import { EXTENSION_NAME } from "../constants"

/**
 * Logs `message` as a warning of the extension.
 * @param message - the message of the warning
 */
export function logWarning(message: string): void {
    console.warn(`${EXTENSION_NAME}: ${message}`)
}

/**
 * Logs `message` as an error of the extension.
 * @param message - the message of the error
 */
export function logError(message: string): void {
    console.error(`${EXTENSION_NAME}: ${message}`)
}

/**
 * Returns an error of the extension with `message`.
 * @param message - the message of the error
 */
export function createError(message: string): Error {
    return new Error(`${EXTENSION_NAME}: ${message}`)
}
