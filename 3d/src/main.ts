import '../../src/style.css';
import './style3d.css';
import { Ui3D } from './ui3d';

const ui = new Ui3D(document.getElementById('app')!);
ui.showTitle();
(window as unknown as { holdout: Ui3D }).holdout = ui;
