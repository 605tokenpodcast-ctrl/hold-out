"""Which solids, colours and coat go with a name."""
import beast_forms, small_forms, bird_forms
def form_of(name):
    if name in bird_forms.BIRDS: return bird_forms.BIRDS[name]
    if name in beast_forms.FORM: return beast_forms.FORM[name]
    from kill_forms import KILLS, form
    return form(*KILLS[name])
