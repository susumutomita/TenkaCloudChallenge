// What the default export of a finished panel does: it shows a React component in an element of
// the participant portal. The portal knows nothing about React.
//
//   const panel = mount(element, coordinationClient, failed);
//   panel.show(JSON.stringify(props));   // again whenever something changed
//   panel.unmount();
import { Component, createElement } from "react";
import { createRoot } from "react-dom/client";

class Boundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    this.props.failed(error instanceof Error ? error.message : String(error));
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export const mounted = (Panel) => (element, coordinationClient, failed) => {
  const root = createRoot(element);
  let props = { coordinationClient };
  return {
    show(text) {
      const next = JSON.parse(text);
      for (const [name, value] of Object.entries(next)) {
        // An effect of the panel runs again for another object, even when it says the same.
        if (JSON.stringify(props[name]) === JSON.stringify(value)) next[name] = props[name];
      }
      props = { ...next, coordinationClient };
      root.render(createElement(Boundary, { failed }, createElement(Panel, props)));
    },
    unmount: () => root.unmount(),
  };
};
