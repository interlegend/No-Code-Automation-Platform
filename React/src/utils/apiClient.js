let onUnauthorizedHandler = null;

export function setOnUnauthorizedHandler(handler) {
  onUnauthorizedHandler = handler;
}

export async function apiFetch(url, options = {}) {
  const { headers = {}, skipUnauthorizedHook = false, ...rest } = options;

  const finalHeaders = {
    "X-Requested-With": "NCAP",
    ...headers,
  };

  if (rest.body && !finalHeaders["Content-Type"]) {
    finalHeaders["Content-Type"] = "application/json";
  }

  const response = await fetch(url, {
    credentials: "include",
    headers: finalHeaders,
    ...rest,
  });

  if (response.status === 401 && !skipUnauthorizedHook && onUnauthorizedHandler) {
    onUnauthorizedHandler();
  }

  return response;
}
