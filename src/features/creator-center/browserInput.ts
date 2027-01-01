type Command = {
  id: string;
  accountId: string;
  origin: string;
  input: Record<string, unknown>;
};

// Only combine adjacent wheel events that haven't been sent yet.
export function createInputQueue(
  dispatch: (command: Command) => Promise<void>,
  fail: (e: unknown) => void,
) {
  let tail = Promise.resolve();
  let pending: Command | undefined;
  return (command: Command) => {
    const { input, id, origin, accountId } = command;
    if (
      input.kind === "wheel" &&
      pending &&
      pending.id === id &&
      pending.origin === origin &&
      pending.accountId === accountId
    ) {
      pending.input = {
        ...input,
        dx: Number(pending.input.dx) + Number(input.dx),
        dy: Number(pending.input.dy) + Number(input.dy),
      };
      return tail;
    }
    pending = input.kind === "wheel" ? command : undefined;
    tail = tail
      .then(() => {
        if (pending === command) pending = undefined;
        return dispatch(command);
      })
      .catch(fail);
    return tail;
  };
}
