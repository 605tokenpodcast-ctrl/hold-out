import '../../src/style.css';
import './style3d.css';
import { loadBeasts } from './beasts';
import { loadPhotos } from './photos';
import { useMusic } from './music';
import { useRecordings } from './recordings';
import { Ui3D } from './ui3d';

void loadPhotos().then(loadBeasts); // the animals after: none shows itself in the first minutes
useRecordings();
useMusic();
const ui = new Ui3D(document.getElementById('app')!);
ui.showTitle();
(window as unknown as { holdout: Ui3D }).holdout = ui;
