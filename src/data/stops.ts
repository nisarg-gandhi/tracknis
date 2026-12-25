export const STOPS = ['start', 'serving-labs', 'stylelens', 'cifar-diffusion', 'moon-crossing', 'finish'] as const;
export type StopId = (typeof STOPS)[number];
export const isStop = (id: string): id is StopId => (STOPS as readonly string[]).includes(id);
