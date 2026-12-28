/**
 * The calls of one scenario, as its entries in the API console.
 *
 * A call is `[route, Japanese, English, input]`. `input` names what the caller
 * fills in: `query` and `headers` map a name to an example, `body` is an example
 * object, and `signedIn` sends the token of the console's **Authorize** button
 * (OpenAPI does not let an entry have an `Authorization` field of its own).
 */
export const apiPaths = (calls) => (lang) => {
  const paths = {};
  for (const [route, ja, en, input = {}] of calls) {
    const [method, path] = route.split(" ");
    const fields = (place, named = {}) =>
      Object.entries(named).map(([name, example]) => ({
        name,
        in: place,
        required: false,
        schema: { type: "string" },
        description: example,
      }));
    const parameters = [...fields("query", input.query), ...fields("header", input.headers)];
    paths[path] = {
      ...paths[path],
      [method.toLowerCase()]: {
        summary: lang === "en" ? en : ja,
        ...(parameters.length > 0 ? { parameters } : {}),
        ...(input.body
          ? {
              requestBody: {
                required: true,
                content: { "application/json": { schema: { type: "object", example: input.body } } },
              },
            }
          : {}),
        ...(input.signedIn ? { security: [{}, { token: [] }] } : {}),
        responses: { default: { description: lang === "en" ? "the answer" : "応答" } },
      },
    };
  }
  return paths;
};

/** What the **Authorize** button asks for, in a scenario with `signedIn` calls. */
export const authorize = (lang) => ({
  securitySchemes: {
    token: {
      type: "http",
      scheme: "bearer",
      description:
        lang === "en"
          ? "Enter only the token. The console adds `Bearer`. To send as someone else or as nobody, open this again and press Logout."
          : "token だけを入れます。 `Bearer` はコンソールが付けます。 別の人として、 または誰でもない人として送るときは、 もう一度ここを開いて Logout を押します。",
    },
  },
});
