// jsdom に無い、ui-sdk のポップアップが使う API を補う。
HTMLElement.prototype.showPopover = function () {}
HTMLElement.prototype.hidePopover = function () {}
Element.prototype.getAnimations = () => []
Element.prototype.checkVisibility = () => true
Element.prototype.scrollIntoView ??= function () {}
document.elementFromPoint ??= () => null
document.elementsFromPoint ??= () => []
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
const style = document.createElement('style')
style.textContent = '[popover] { display: block !important }'
document.head.append(style)
