import { saveSlots } from './slots';

/** The 2D game's saves on this device. (The 3D game puts its own, 3d/src/save3d.ts, in this file's place.) */
export const { loadSave, writeSave, clearSave, holdRun, myChallenges, rememberChallenge } = saveSlots('holdout.save.v1', 'holdout.challenges');
