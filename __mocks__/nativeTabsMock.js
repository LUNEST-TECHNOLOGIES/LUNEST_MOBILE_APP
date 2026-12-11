const React = require('react');
const { View } = require('react-native');

const NativeTabs = ({ children, ...props }) => React.createElement(View, props, children);
NativeTabs.Trigger = ({ children, ...props }) => React.createElement(View, props, children);
NativeTabs.Trigger.Label = ({ children }) => React.createElement(View, null, children);
NativeTabs.Trigger.Icon = () => null;
NativeTabs.Trigger.Badge = ({ children }) => React.createElement(View, null, children);

module.exports = { NativeTabs };
