import '../../src/style.css';
import { STYLE_KITS } from '../../src/ui/kits';
import './style3d.css';
import { useBeds } from './beds';
import { useBody } from './bodysounds';
import { useFireNoises } from './firenoise';
import { paintAhead } from './paint';
import { loadPhotos } from './photos';
import { useMusic } from './music';
import { useNoises } from './noises';
import { useRecordings } from './recordings';
import { SKY_AHEAD } from './sky';
import { useSpace } from './space';
import { Ui3D } from './ui3d';
import { warmUp } from './warm';

useSpace(); // first: the fire and everything else is heard through it
useFireNoises(); // before the recordings, which play whatever fire it leaves them
useRecordings();
useBody();
useNoises();
useBeds();
useMusic();
const ui = new Ui3D(document.getElementById('app')!);
ui.showTitle();
void loadPhotos().then(() => paintAhead(SKY_AHEAD)).then(() => (ui.phaser ? undefined : warmUp([...STYLE_KITS[0].items])));
(window as unknown as { holdout: Ui3D }).holdout = ui;
