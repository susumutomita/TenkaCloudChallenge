// TenkaCloud bounds a browser request to five seconds. The console opts into
// short polls for long operations so even a ten-second Worker timeout arrives.
const pending = new Map();

export async function respond(res, send, work, id) {
  const task = work ?? pending.get(id);
  if (!task) return send(res, 404, { message: "Operation expired" });
  const timer = setTimeout(() => {
    pending.set(id, task);
    setTimeout(() => pending.delete(id), 60000).unref();
    send(res, 202, { pending: id });
  }, 2000);
  try {
    const result = await task;
    if (!res.headersSent) send(res, 200, result);
  } catch (error) {
    if (!res.headersSent) throw error;
  } finally {
    clearTimeout(timer);
    if (res.statusCode !== 202) pending.delete(id);
  }
}
