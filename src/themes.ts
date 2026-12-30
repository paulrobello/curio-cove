import { brightThemes } from "./themes-bright";
import { coastThemes } from "./themes-coast";
import { expansionBrightThemes } from "./themes-expansion-bright";
import { expansionCoastThemes } from "./themes-expansion-coast";
import type { ThemeDefinition } from "./contracts";
import { extraItems } from "./themes-extra";
// Keep IDs and category variant indices stable; append new worlds, never reorder existing art.
const all = [...brightThemes, ...coastThemes, ...expansionBrightThemes, ...expansionCoastThemes].map(theme=>({...theme,items:[...theme.items,...(extraItems[theme.id]??[])]}));
const order = ["classroom", "antique", "craft", "poolside", "bakery"];
export const themes: ThemeDefinition[] = order.flatMap(id => all.filter(theme => theme.id === id));
for (const theme of all) if (!order.includes(theme.id)) themes.push(theme);
