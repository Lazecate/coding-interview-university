export { BaseAdapter } from './base.adapter';
export { ChatboxAdapter } from './chatbox.adapter';
export { InputOnlyAdapter } from './input-only.adapter';
export { ApiAdapter } from './api.adapter';
export { AutonomousAdapter } from './autonomous.adapter';

import { ChatboxAdapter } from './chatbox.adapter';
import { InputOnlyAdapter } from './input-only.adapter';
import { ApiAdapter } from './api.adapter';
import { AutonomousAdapter } from './autonomous.adapter';
import type { UIType, UIAdapter } from '../types';

export const createAdapter = (type: UIType): UIAdapter => {
  switch (type) {
    case 'chatbox':
      return new ChatboxAdapter();
    case 'input_only':
      return new InputOnlyAdapter();
    case 'api':
      return new ApiAdapter();
    case 'autonomous':
      return new AutonomousAdapter();
    default:
      throw new Error(`Unknown adapter type: ${type}`);
  }
};
