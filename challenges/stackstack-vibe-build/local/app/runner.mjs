// Runs the participant's code in a process of its own. See feature.mjs.
const loaded = import(`file://${process.argv[2]}`);
loaded.catch(() => {});

const send = process.send.bind(process);
process.on("message", async ({ id, name, argument }) => {
  try {
    const { [name]: run } = await loaded;
    if (typeof run !== "function") throw new Error(`"export function ${name}" is missing`);
    send({ id, ok: true, value: (await run(argument)) ?? null });
  } catch (error) {
    send({ id, ok: false, error: String(error?.stack?.match(/^\w*Error: .*/m)?.[0] ?? error) });
  }
});
