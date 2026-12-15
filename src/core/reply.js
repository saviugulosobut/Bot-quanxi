"use strict";

class ReplyUncertain extends Error {
  constructor(cause) {
    super("Reply delivery was not confirmed", { cause });
    this.name = "ReplyUncertain";
  }
}
async function reply(message, ...args) {
  try {
    return await message.reply(...args);
  } catch (error) {
    throw new ReplyUncertain(error);
  }
}
function rethrowReply(error) {
  if (error instanceof ReplyUncertain) throw error;
}
module.exports = { reply, rethrowReply };
