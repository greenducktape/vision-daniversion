/** Web apps VISION shows inside its window (Coda, Metricool), all in one saved session. */
export const WEB_PARTITION = 'persist:web';

/** The BWTV 2.0 doc on Superhuman Docs (Coda's new name); coda.io links redirect here. */
export const CODA_BOARD_URL = 'https://docs.superhuman.com/d/_dadITb5Jd06';
export const METRICOOL_PLANNER_URL = 'https://app.metricool.com/planner?blogId=6061560';

/** Hosts a <webview> may start on; links inside may go anywhere the page sends them. */
const HOSTS = ['coda.io', 'superhuman.com', 'metricool.com', 'google.com'];

export function isAllowedWebPage(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === 'https:' && HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`));
  } catch {
    return false;
  }
}
