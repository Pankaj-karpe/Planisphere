import { LayoutController } from '@/workers/graphLayoutCore';

interface WorkerScope {
  onmessage: ((e: MessageEvent<unknown>) => void) | null;
  postMessage(message: unknown, transfer: Transferable[]): void;
}
const scope = self as unknown as WorkerScope;
const controller = new LayoutController((message, transfer) => scope.postMessage(message, transfer));

let timer: ReturnType<typeof setTimeout> | undefined;
const pump = (): void => {
  timer = undefined;
  if (controller.tick()) timer = setTimeout(pump, 0); // yield so new messages can interrupt
};

scope.onmessage = (e) => {
  if (controller.handle(e.data) && timer === undefined) timer = setTimeout(pump, 0);
};