// The browser on the laptop: a frame with the web UI of the device.

const SCOPE = "laptop/";
const session = crypto.randomUUID();

/** The element for the laptop screen: an address bar and the web UI. */
export function createBrowser() {
  const element = document.createElement("div");
  element.className = "browser";
  element.innerHTML = `
    <div class="browser-bar"><i></i><i></i><i></i><span>http://iot12.local</span></div>
    <div class="browser-page"><p>Waiting for the IoT12 to connect to the WiFi network...</p></div>`;
  return element;
}

/** Links to an absolute path leave the scope of the service worker, so make them relative. */
function keepLinksInside(page) {
  for (const link of page.querySelectorAll('a[href^="/"]')) link.setAttribute("href", `.${link.getAttribute("href")}`);
}

/** Opens the web UI. `send` gets each request and the port for the answer. */
export async function openWebUi(element, send) {
  const page = element.querySelector(".browser-page");
  if (!navigator.serviceWorker) {
    page.innerHTML = "<p>This browser does not support service workers, so the web UI is not available.</p>";
    return;
  }
  navigator.serviceWorker.addEventListener("message", ({ data, ports }) => {
    if (data.session === session) send(data.request, ports[0]);
  });
  navigator.serviceWorker.startMessages();
  const registration = await navigator.serviceWorker.register(`${SCOPE}sw.js`, { updateViaCache: "none" });
  const worker = registration.installing ?? registration.waiting ?? registration.active;
  if (worker.state !== "activated") {
    await new Promise((resolve) => {
      worker.addEventListener("statechange", () => worker.state === "activated" && resolve());
    });
  }

  const frame = document.createElement("iframe");
  frame.title = "IoT12 web UI";
  frame.onload = () => keepLinksInside(frame.contentDocument);
  frame.src = `${SCOPE}${session}/`;
  page.replaceChildren(frame);
}
