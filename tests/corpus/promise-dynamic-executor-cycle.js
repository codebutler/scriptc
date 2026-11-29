// Cycles through the resolving functions of dynamically typed promises: an
// object holds a resolve or reject function, and the promise settles with
// the object (or an error that holds it). The resolving functions capture
// their promise in boxes the cycle collector walks, so each dropped cycle
// is collected. The sanitized lane's RC audit fails if any cycle below
// leaks.
//
// The promises stay in locals: a dynamic object's edge to a promise it
// holds as a property is not traced (SCR_DYN_PROMISE), so a cycle through
// that edge is never collected whatever the resolving functions capture.
let total = 0;
for (let i = 0; i < 200; i++) {
  // 1. object -> resolve -> promise -> fulfilled with the object
  const fulfilled = { n: i };
  const fulfilledPromise = new Promise((resolve) => {
    fulfilled.settle = () => resolve(fulfilled);
  });
  fulfilled.settle();
  total += (await fulfilledPromise).n;

  // 2. object -> reject -> promise -> rejected with an error that holds
  // the object
  const rejected = { n: i };
  const rejectedPromise = new Promise((_resolve, reject) => {
    rejected.fail = () => {
      const error = new Error("rejected");
      error.owner = rejected;
      reject(error);
    };
  });
  rejected.fail();
  try {
    await rejectedPromise;
  } catch (error) {
    total += error.owner.n;
  }

  // 3. a thenable keeps the resolve function its adoption job passes it;
  // the adopting promise is fulfilled with the thenable's holder
  const holder = { n: i };
  holder.thenable = {
    then(resolve) {
      holder.resolveLater = resolve;
    },
  };
  const adopting = new Promise((resolve) => resolve(holder.thenable));
  await null;
  await null;
  holder.resolveLater({ holder });
  total += (await adopting).holder.n;

  // 4. the executor resolves with a thenable that settles with its holder
  // through a resolve function the holder keeps
  const chained = { n: i };
  const chainedPromise = new Promise((resolve) => {
    resolve({
      then(next) {
        chained.next = next;
        next(chained);
      },
    });
  });
  total += (await chainedPromise).n;
}
console.log("total", total);
