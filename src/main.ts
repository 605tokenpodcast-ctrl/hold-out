import './style.css';
import { Ui } from './ui/ui';

const ui = new Ui(document.getElementById('app')!);
ui.showTitle();
(window as unknown as { holdout: Ui }).holdout = ui;
