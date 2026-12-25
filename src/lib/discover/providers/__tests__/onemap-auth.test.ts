
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const fetchMock = vi.fn();

const AUTH_URL =
  "https://www.onemap.gov.sg/api/auth/post/getToken";

const TEST_EMAIL = "test@example.com";
const TEST_PASSWORD = "test-password";

const NOW_SECONDS = 1_700_000_000;

function createTokenResponse(
  token = "test-access-token",
  expiry = NOW_SECONDS + 3600,
) {
  return new Response(
    JSON.stringify({
      access_token: token,
      expiry_timestamp: expiry,
    }),
    {
      status: 200,
      headers: { "Content-Type": "application/json" },
    },
  );
}

async function loadAuthModule() {
  vi.resetModules();

  return import("../onemap-auth");
}

describe("OneMap authentication", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();

    vi.stubEnv("ONEMAP_EMAIL", TEST_EMAIL);
    vi.stubEnv("ONEMAP_PASSWORD", TEST_PASSWORD);

    vi.stubGlobal("fetch", fetchMock);

    vi.spyOn(Date, "now").mockReturnValue(
      NOW_SECONDS * 1000,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("sends credentials to the OneMap authentication endpoint", async () => {
    fetchMock.mockResolvedValue(
      createTokenResponse(),
    );

    const { getOneMapToken } = await loadAuthModule();

    const token = await getOneMapToken();

    expect(token).toBe("test-access-token");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, options] = fetchMock.mock.calls[0];

    expect(url).toBe(AUTH_URL);
    expect(options.method).toBe("POST");

    expect(options.headers).toEqual({
      "Content-Type": "application/json",
      Accept: "application/json",
    });

    expect(JSON.parse(options.body)).toEqual({
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
    });

    expect(options.signal).toBeDefined();
  });

  it("reuses a valid cached token", async () => {
    fetchMock.mockResolvedValue(
      createTokenResponse(),
    );

    const { getOneMapToken } = await loadAuthModule();

    const firstToken = await getOneMapToken();
    const secondToken = await getOneMapToken();

    expect(firstToken).toBe(secondToken);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("normalizes millisecond expiry timestamps", async () => {
    fetchMock.mockResolvedValue(
      createTokenResponse(
        "millisecond-token",
        (NOW_SECONDS + 3600) * 1000,
      ),
    );

    const { getOneMapToken } = await loadAuthModule();

    await expect(getOneMapToken()).resolves.toBe("millisecond-token");
  });

  it("refreshes a token when it has expired", async () => {
    fetchMock
      .mockResolvedValueOnce(
        createTokenResponse(
          "old-token",
          NOW_SECONDS + 30,
        ),
      )
      .mockResolvedValueOnce(
        createTokenResponse(
          "new-token",
          NOW_SECONDS + 3600,
        ),
      );

    const { getOneMapToken } = await loadAuthModule();

    const firstToken = await getOneMapToken();
    const secondToken = await getOneMapToken();

    expect(firstToken).toBe("old-token");
    expect(secondToken).toBe("new-token");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("throws when OneMap credentials are missing", async () => {
    vi.stubEnv("ONEMAP_EMAIL", "");
    vi.stubEnv("ONEMAP_PASSWORD", "");

    const { getOneMapToken } = await loadAuthModule();

    await expect(
      getOneMapToken(),
    ).rejects.toThrow(
      "Missing ONEMAP_EMAIL or ONEMAP_PASSWORD.",
    );

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("throws when the authentication endpoint returns an HTTP error", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          error: "Invalid credentials",
        }),
        {
          status: 401,
          statusText: "Unauthorized",
          headers: {
            "Content-Type": "application/json",
          },
        },
      ),
    );

    const { getOneMapToken } = await loadAuthModule();

    await expect(
      getOneMapToken(),
    ).rejects.toThrow(
      "OneMap authentication failed (HTTP 401): Invalid credentials",
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("throws when the authentication endpoint returns invalid JSON", async () => {
    fetchMock.mockResolvedValue(
      new Response("invalid-json", {
        status: 200,
      }),
    );

    const { getOneMapToken } = await loadAuthModule();

    await expect(
      getOneMapToken(),
    ).rejects.toThrow(
      "OneMap authentication returned an unexpected response (HTTP 200).",
    );
  });

  it("throws when the authentication response is missing token details", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          access_token: "test-token",
        }),
        {
          status: 200,
          headers: {
            "Content-Type": "application/json",
          },
        },
      ),
    );

    const { getOneMapToken } = await loadAuthModule();

    await expect(
      getOneMapToken(),
    ).rejects.toThrow(
      "OneMap authentication response is missing token details.",
    );
  });

  it("throws when the authentication details are invalid", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          access_token: "",
          expiry_timestamp: "invalid",
        }),
        {
          status: 200,
          headers: {
            "Content-Type": "application/json",
          },
        },
      ),
    );

    const { getOneMapToken } = await loadAuthModule();

    await expect(
      getOneMapToken(),
    ).rejects.toThrow(
      "OneMap returned invalid authentication details.",
    );
  });

  it("deduplicates concurrent authentication requests", async () => {
    let resolveAuthentication!: (
      response: Response,
    ) => void;

    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveAuthentication = resolve;
        }),
    );

    const { getOneMapToken } = await loadAuthModule();

    const firstRequest = getOneMapToken();
    const secondRequest = getOneMapToken();

    expect(fetchMock).toHaveBeenCalledTimes(1);

    resolveAuthentication(createTokenResponse());

    const [firstToken, secondToken] = await Promise.all([
      firstRequest,
      secondRequest,
    ]);

    expect(firstToken).toBe("test-access-token");
    expect(secondToken).toBe("test-access-token");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("refreshes the token and retries a request after HTTP 401", async () => {
    fetchMock
      .mockResolvedValueOnce(
        createTokenResponse("old-token"),
      )
      .mockResolvedValueOnce(
        new Response("Unauthorized", {
          status: 401,
        }),
      )
      .mockResolvedValueOnce(
        createTokenResponse("new-token"),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
          }),
          {
            status: 200,
            headers: {
              "Content-Type": "application/json",
            },
          },
        ),
      );

    const { oneMapGet } = await loadAuthModule();

    const response = await oneMapGet(
      "https://www.onemap.gov.sg/api/test",
    );

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(4);

    const firstRequestOptions = fetchMock.mock.calls[1][1];
    const secondRequestOptions = fetchMock.mock.calls[3][1];

    expect(
      firstRequestOptions.headers.Authorization,
    ).toBe("old-token");

    expect(
      secondRequestOptions.headers.Authorization,
    ).toBe("new-token");
  });
});
