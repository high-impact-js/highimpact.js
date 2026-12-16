import { Advantage } from "@src/advantage";
import { AdvantageFormatName, AdvantageMidscrollBehavior } from "@src/types";

/*
Publisher side. The integration options are the publisher's settings for
this site or market. The creative can ask for a lower height, never a
higher one, and only for the behaviors listed in allowedBehaviors.

Demo knobs:
  ?behavior=fixed        the creative asks for the fixed behavior
  ?creativeHeight=90vh   the creative asks for this height
  ?allowed=fixed         the publisher only allows these behaviors
*/
const params = new URLSearchParams(location.search);
const allowed = params.get("allowed");

Advantage.getInstance().configure({
    formatIntegrations: [
        {
            format: AdvantageFormatName.Midscroll,
            options: {
                height: "70vh",
                ...(allowed && {
                    allowedBehaviors: allowed.split(",") as AdvantageMidscrollBehavior[]
                })
            }
        }
    ]
});

// Pass the creative's knobs on to the creative iframe.
const iframe = document.querySelector<HTMLIFrameElement>("#scroll-wrapper iframe");
const creativeParams = new URLSearchParams();
for (const key of ["behavior", "creativeHeight"]) {
    const value = params.get(key);
    if (value) creativeParams.set(key, value);
}
if (iframe && creativeParams.size) iframe.src = `./creative.html?${creativeParams}`;
