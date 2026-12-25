import '../../src/style.css';
import './style3d.css';
import { paintAhead } from './paint';
import { loadPhotos } from './photos';
import { useMusic } from './music';
import { useRecordings } from './recordings';
import { SKY_AHEAD } from './sky';
import { Ui3D } from './ui3d';

void loadPhotos().then(() => paintAhead(SKY_AHEAD));
useRecordings();
useMusic();
const ui = new Ui3D(document.getElementById('app')!);
ui.showTitle();
(window as unknown as { holdout: Ui3D }).holdout = ui;
