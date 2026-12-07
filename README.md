# Package Status Widget

> **Install from the package source:** [mattcarvercom.github.io/packages](https://mattcarvercom.github.io/packages/) has the setup steps and every package, with update notices in Package Center.

A widget for the DSM widget box (the panel on the right of the desktop) that tells you when a package is **stopped**. A stopped package, such as Tailscale or a backup tool, is easy to miss: Package Center shows it only when you go and look.

- **Quiet while everything runs:** "All 22 running" in green, and nothing else on the card.
- **Package updates:** when any of Package Center's sources (Synology's and the ones you added under Package Center > Settings) offers a newer version of an installed package, a blue note ("↑ 1 update", "↑ 2 updates") appears beside the headline, in the collapsed card too, like the Containers widget; the open card lists each package as a row with its installed and offered version. It is a note, not a problem: the status color does not change, and a muted or hidden package is left out. The offers are asked for every 15 minutes, not every minute.
- **When something stops:** the card turns amber ("1 stopped") or red ("1 with a problem" for a package in any other bad state) and lists only the packages that are not running, with their status.
- **Collapsed (half-height) card:** one line, such as "1 stopped: Tailscale". Minimized, the taskbar button carries the same colored dot and tooltip, so you notice it with the card out of the way.
- Hover a row for its status and version; click the card to open Package Center.
- **Settings (the gear, "Customize Widget"):** a table of your packages with a **Mute** and a **Hide** column. Mute: for one you stopped on purpose. It no longer turns the card amber or red and is not counted, but is still listed, dimmed, in the open card. Hide: never shown or counted. Saved per DSM user.

It reads Package Center's own web API in your signed-in session, once a minute and only while the browser tab is visible. There is no service and no extra login, nothing leaves the NAS, and it only reads: it never starts, stops or changes a package. Like Package Center, it is for administrators.

Add it with the **+** button in the widget box. Requires DSM 7.2.

## Install

### From Package Center (recommended)

Add the package source once and DSM offers new versions as updates:

1. In DSM open **Package Center > Settings > Package Sources** and choose **Add**.
2. Name it anything and enter `https://mattcarvercom.github.io/packages/index.json`. It must be the `index.json` address.
3. In the same Settings window, **Trust level** must allow publishers other than Synology.
4. Open **Community**, find **Package Status Widget** and choose **Install**. DSM warns that the package is not from Synology; that is expected for every package that is not.

The source also carries the other DSM packages from this account. How it works: [mattcarvercom/packages](https://github.com/mattcarvercom/packages).

### Manual install

Download the `.spk` from [Releases](https://github.com/mattcarvercom/package-status-widget-spk/releases), then Package Center > **Manual Install**.

## Notes

DSM's widget box is not a documented API, so a DSM update could change it. The widget then shows nothing; it never breaks the desktop.

## Develop

`node --test test/package.test.js` runs the checks that need no DSM. The package is an spksrc recipe in `recipe/spk/package-status-widget`.
