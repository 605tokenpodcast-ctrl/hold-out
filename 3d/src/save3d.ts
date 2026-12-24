import { saveSlots } from '../../src/ui/slots';

/** The 3D game's saves on this device, in slots of their own, so a run in one game never touches a run in the other even on the same site. */
export const { loadSave, writeSave, clearSave, holdRun, myChallenges, rememberChallenge } = saveSlots('holdout3d.save.v1', 'holdout3d.challenges');
