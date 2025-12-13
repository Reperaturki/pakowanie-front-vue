import mitt from 'mitt';

type Events = {
  refreshShortages: void;
};

export const eventBus = mitt<Events>();
