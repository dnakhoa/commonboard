// Sends a file to a signed upload address from the browser. Written on XMLHttpRequest rather
// than fetch because only it reports how much of the body has gone, which the card shows.

/** What `sendFile` rejects with when it was stopped with `cancel()`. */
export class UploadCancelled extends Error {
  constructor() {
    super("Upload cancelled");
  }
}

export function sendFile(
  url: string,
  file: File,
  onProgress: (percent: number) => void,
): { done: Promise<void>; cancel: () => void } {
  const request = new XMLHttpRequest();
  const done = new Promise<void>((resolve, reject) => {
    request.open("PUT", url);
    request.setRequestHeader("content-type", file.type || "application/octet-stream");
    request.setRequestHeader("x-upsert", "false");
    request.upload.onprogress = (event) => {
      // Held at 99 until storage has answered: the last step is storage keeping the file.
      if (event.lengthComputable) onProgress(Math.min(99, Math.floor((event.loaded / event.total) * 100)));
    };
    request.onload = () =>
      request.status >= 200 && request.status < 300
        ? resolve()
        : reject(new Error(`Storage answered ${request.status}`));
    request.onerror = () => reject(new Error("The upload didn't reach storage"));
    request.onabort = () => reject(new UploadCancelled());
    request.send(file);
  });
  return { done, cancel: () => request.abort() };
}
