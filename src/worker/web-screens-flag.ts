export type WebScreensFlagEnv = { WEB_SCREENS_ENABLED?: string };

export const isWebScreensEnabled = (env: WebScreensFlagEnv) => env.WEB_SCREENS_ENABLED === "true";
