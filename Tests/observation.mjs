// A stalled NSWorkspace query provides no evidence. Only the read is
// repeated by the bounded polling loop, never the submission.
export function observe(read) {
  try { return read(); }
  catch (error) {
    if (error.code === 'ETIMEDOUT') return null;
    throw error;
  }
}
