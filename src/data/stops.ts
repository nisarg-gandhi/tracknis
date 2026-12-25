export const STOPS = ['start', 'serving-labs', 'stylelens', 'cifar-diffusion', 'pit-lane', 'finish'] as const;
export type StopId = (typeof STOPS)[number];
/** The landing page lies above the lap. It is a place to go, but not a stop on it. */
export type Place = StopId | 'landing';
export const isStop = (id: string): id is StopId => (STOPS as readonly string[]).includes(id);
