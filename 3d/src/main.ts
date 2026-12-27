import '../../src/style.css';
import './style3d.css';
import { useFireNoises } from './firenoise';
import { paintAhead } from './paint';
import { loadPhotos } from './photos';
import { useMusic } from './music';
import { useNoises } from './noises';
import { useRecordings } from './recordings';
import { SKY_AHEAD } from './sky';
import { Ui3D } from './ui3d';

void loadPhotos().then(() => paintAhead(SKY_AHEAD));
useFireNoises(); // before the recordings, which play whatever fire it leaves them
useRecordings();
useNoises();
useMusic();
const ui = new Ui3D(document.getElementById('app')!);
ui.showTitle();
(window as unknown as { holdout: Ui3D }).holdout = ui;
