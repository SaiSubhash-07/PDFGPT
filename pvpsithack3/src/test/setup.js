import '@testing-library/jest-dom';

// Polyfill IntersectionObserver & matchMedia for jsdom component tests
global.IntersectionObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

window.matchMedia =
  window.matchMedia ||
  function () {
    return {
      matches: false,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
    };
  };
