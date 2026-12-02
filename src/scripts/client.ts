// Single client entry so the shared src/lib/site.ts is inlined into one chunk
// (two requests, no import waterfall) instead of a separate module.

import './trusted-types';
import './fight';
import './hue';
import './prefs';
import './search';
import './stats';
import './connections';
import './views';
import './vim';
