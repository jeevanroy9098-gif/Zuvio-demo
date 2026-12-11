let checkoutAttempt = null;
let placing = false;
let applied = null;
let foods = [];
let restaurants = [];
let fee = 30;
let active = 'All';
let selected = null;
let cart = {};
let orderSnapshot;
const storageKey = 'zuvioCart';
try {
  const saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
  if (saved && [...$('area').options].some(option => option.value === saved.area)) {
    $('area').value = saved.area;
    cart = saved.cart || {};
  } else {
    cart = JSON.parse(sessionStorage.getItem('zuvio3Cart') || '{}') || {};
  }
} catch {}
if (!cart || typeof cart !== 'object' || Array.isArray(cart)) cart = {};

function items() {
  return foods.filter(food => Number.isInteger(cart[food.id]) && cart[food.id] > 0);
}
function total() {
  return items().reduce((sum, food) => sum + food.price * cart[food.id], 0);
}
function updateCart() {
  applied = null;
  $('couponStatus').textContent = '';
  try { sessionStorage.setItem(storageKey, JSON.stringify({ area: $('area').value, cart })); } catch {}
  $('cartCount').textContent = items().reduce((sum, food) => sum + cart[food.id], 0);
  renderCart();
}
function filters() {
  const area = $('area').value;
  const cuisines = ['All', ...new Set(foods.filter(food => food.area === area).map(food => food.category))];
  if (!cuisines.includes(active)) active = 'All';
  $('categories').replaceChildren();
  for (const cuisine of cuisines) {
    const button = document.createElement('button');
    button.className = 'cat';
    button.type = 'button';
    button.setAttribute('aria-pressed', active === cuisine);
    button.textContent = cuisine === 'All' ? 'All cuisines' : cuisine;
    button.onclick = () => {
      active = cuisine;
      for (const option of $('categories').children) option.setAttribute('aria-pressed', option === button);
      renderFoods();
    };
    $('categories').append(button);
  }
}
function matchingDishes(restaurant) {
  const query = $('search').value.toLowerCase().trim();
  return foods.filter(food => food.restaurant_id === restaurant.id
    && (active === 'All' || food.category === active)
    && query.split(/\s+/).every(word => `${food.name} ${restaurant.name} ${food.category} ${food.description}`.toLowerCase().includes(word)));
}
function renderFoods() {
  const area = $('area').value;
  const results = restaurants.filter(restaurant => restaurant.area === area && matchingDishes(restaurant).length);
  $('resultCount').textContent = `${results.length} ${results.length === 1 ? 'restaurant' : 'restaurants'}`;
  $('restaurantGrid').innerHTML = results.map(restaurant => {
    const menu = foods.filter(food => food.restaurant_id === restaurant.id);
    const cuisine = [...new Set(menu.map(food => food.category))].join(' · ');
    const info = restaurant.eta || `${menu.length} dishes`;
    const art = restaurant.image
      ? `<img src="./assets/${esc(restaurant.image)}.webp" width="512" height="512" alt="" loading="lazy">`
      : '<span aria-hidden="true">🍽️</span>';
    return `<article class="card">
      <div class="foodpic">${art}<span class="tag">Demo</span></div>
      <div class="info"><div class="row"><h3>${esc(restaurant.name)}</h3>${restaurant.rating ? `<span class="rating" title="Sample rating" aria-label="Sample rating: ${esc(restaurant.rating)} out of 5">★ ${esc(restaurant.rating)}</span>` : ''}</div>
      <p>${esc(cuisine)}</p>
      <div class="row card-bottom"><span class="notice">${esc(info)}</span><button type="button" class="secondary" data-menu="${restaurant.id}" aria-label="View menu for ${esc(restaurant.name)}">View menu</button></div>
      </div></article>`;
  }).join('') || '<p class="empty">No restaurants match your search. Try another dish or cuisine.</p>';
}
async function catalog() {
  const data = await api('catalog');
  foods = data.menu;
  restaurants = data.restaurants;
  fee = data.fee;
  for (const id of Object.keys(cart)) {
    if (!foods.some(food => food.id === Number(id) && food.area === $('area').value) || !Number.isInteger(cart[id]) || cart[id] < 1) delete cart[id];
    else cart[id] = Math.min(cart[id], 20);
  }
  filters();
  renderFoods();
  updateCart();
}
function renderMenu() {
  const restaurant = restaurants.find(entry => entry.id === selected);
  if (!restaurant) return;
  $('menuTitle').textContent = restaurant.name;
  const menu = foods.filter(food => food.restaurant_id === selected);
  const matched = new Set(matchingDishes(restaurant).map(food => food.id));
  const ordered = [...menu].sort((left, right) => Number(matched.has(right.id)) - Number(matched.has(left.id)));
  $('menuItems').innerHTML = ordered.map(food => `<div class="cartline">
    <div><strong>${esc(food.name)}</strong><p class="notice">${esc(food.description)}</p><p class="notice">${money(food.price)}</p></div>
    <button class="secondary" type="button" data-add="${food.id}" aria-label="Add ${esc(food.name)} to cart">${cart[food.id] ? `Add (${cart[food.id]})` : 'Add +'} </button>
    </div>`).join('');
  $('menuCart').hidden = !items().length;
}
function add(id) {
  const food = foods.find(entry => entry.id === id);
  if (!food) return;
  if (items().some(entry => entry.restaurant_id !== food.restaurant_id)) {
    if (!confirm('Start a new cart for this restaurant? Your current items will be removed.')) return;
    cart = {};
    $('coupon').value = '';
  }
  if ((cart[id] || 0) >= 20) {
    $('menuNotice').textContent = 'You can add up to 20 of each dish.';
    return;
  }
  cart[id] = (cart[id] || 0) + 1;
  updateCart();
  renderMenu();
  $('menuItems').querySelector(`[data-add="${id}"]`)?.focus({ preventScroll: true });
  $('menuNotice').textContent = `${food.name} added. ${cart[id]} in cart.`;
}
function changeQty(id, delta) {
  if (placing || !cart[id]) return;
  cart[id] += delta;
  if (cart[id] <= 0) delete cart[id];
  else cart[id] = Math.min(20, cart[id]);
  updateCart();
  const replacement = $('cartItems').querySelector(`[data-item="${id}"][data-delta="${delta}"]:not(:disabled)`);
  (replacement || $('cartItems').querySelector('button:not(:disabled)') || $('closeCart')).focus({ preventScroll: true });
}
function openCart() {
  if ($('menuModal').open) $('menuModal').close();
  $('checkoutNotice').textContent = '';
  renderCart();
  $('cartModal').showModal();
}
function renderCart() {
  $('cartItems').innerHTML = items().map(food => `<div class="cartline">
    <div><strong>${esc(food.name)}</strong><p class="notice">${money(food.price)} each · ${esc(food.restaurant)}</p></div>
    <div class="quantity">
      <button type="button" data-item="${food.id}" data-delta="-1" aria-label="Remove one ${esc(food.name)}"${placing ? ' disabled' : ''}>−</button>
      <strong>${cart[food.id]}</strong>
      <button type="button" data-item="${food.id}" data-delta="1" aria-label="Add one ${esc(food.name)}"${cart[food.id] >= 20 || placing ? ' disabled' : ''}>+</button>
    </div></div>`).join('') || '<p class="empty">Your cart is empty. Open a restaurant menu to add a dish.</p>';
  const subtotal = total();
  const discount = applied?.discount || 0;
  $('checkoutForm').hidden = !items().length;
  $('subtotal').textContent = money(subtotal);
  $('deliveryFee').textContent = money(fee);
  $('discountLine').hidden = !discount;
  $('discount').textContent = '−' + money(discount);
  $('total').textContent = money(subtotal + fee - discount);
  $('deliveryArea').textContent = $('area').value;
  $('placeOrder').disabled = placing || !items().length;
}
function quotePayload() {
  return { area: $('area').value, items: items().map(food => ({ id: food.id, qty: cart[food.id] })), coupon: $('coupon').value.trim() };
}
function tracking(order) {
  const current = stages.indexOf(order.status);
  const steps = current < 0 ? [] : stages.map((stage, index) => {
    const state = index === current ? 'current' : index < current ? 'done' : '';
    const label = stage === 'New' ? 'Order placed' : stage;
    return `<li class="${state}"${index === current ? ' aria-current="step"' : ''}>${label}</li>`;
  });
  const detail = order.history.map(event => `<li>${esc(event.status)} · ${esc(dateTime(event.at))}${event.reason ? ' · ' + esc(event.reason) : ''}</li>`).join('');
  return `<article class="order-card">
    <div class="row"><h3>${esc(order.restaurant)}</h3><span class="status">${order.status === 'New' ? 'Order placed' : esc(order.status)}</span></div>
    <p class="notice">${esc(order.id)} · ${esc(dateTime(order.created))} · ${money(order.total)}</p>
    <p class="notice">${order.items.map(item => `${esc(item.name)} × ${item.qty}`).join(', ')}</p>
    <p class="notice order-address">${esc(order.address)} · ${esc(order.area)}</p>
    ${steps.length ? `<ol class="progress" aria-label="Order progress">${steps.join('')}</ol>` : ''}
    <p class="notice">${esc(order.payment.status)} · ${esc(order.payment.reference)}</p>
    <details class="notice"><summary>Status history</summary><ol>${detail}</ol></details>
    ${order.status === 'New' ? `<button class="secondary" type="button" data-cancel="${esc(order.id)}">Cancel demo order</button>` : ''}
    </article>`;
}
async function historyRefresh() {
  try {
    const result = await api('orders');
    const snapshot = JSON.stringify(result.orders);
    if (orderSnapshot === snapshot) return;
    orderSnapshot = snapshot;
    $('orderHistory').innerHTML = result.orders.map(tracking).join('') || '<p class="empty">Your demo orders will appear here after checkout.</p>';
  } catch (error) {
    orderSnapshot = undefined;
    $('orderHistory').textContent = error.message;
  }
}
$('search').addEventListener('input', renderFoods);
$('area').onchange = () => {
  cart = {};
  active = 'All';
  $('coupon').value = '';
  filters();
  renderFoods();
  updateCart();
};
$('restaurantGrid').onclick = event => {
  const button = event.target.closest('[data-menu]');
  if (!button) return;
  selected = Number(button.dataset.menu);
  $('menuNotice').textContent = '';
  renderMenu();
  $('menuModal').showModal();
};
$('menuItems').onclick = event => {
  const button = event.target.closest('[data-add]');
  if (button) add(Number(button.dataset.add));
};
$('cartItems').onclick = event => {
  const button = event.target.closest('[data-item]');
  if (button) changeQty(Number(button.dataset.item), Number(button.dataset.delta));
};
$('openCart').onclick = openCart;
$('menuCart').onclick = openCart;
$('closeMenu').onclick = () => $('menuModal').close();
$('closeCart').onclick = () => $('cartModal').close();
closeOnBackdrop($('menuModal'));
closeOnBackdrop($('cartModal'));
$('coupon').oninput = () => {
  applied = null;
  $('couponStatus').textContent = '';
  renderCart();
};
$('applyCoupon').onclick = async () => {
  applied = null;
  renderCart();
  const payload = quotePayload();
  try {
    const quote = await api('quote', payload);
    if (JSON.stringify(payload) !== JSON.stringify(quotePayload())) return;
    applied = quote;
    $('couponStatus').textContent = quote.discount ? 'Coupon applied.' : 'Enter a demo coupon code.';
    renderCart();
  } catch (error) {
    $('couponStatus').textContent = error.message;
  }
};
$('checkoutForm').onsubmit = async event => {
  event.preventDefault();
  if (placing || !items().length) return;
  if ($('coupon').value.trim() && !applied) {
    $('coupon').closest('details').open = true;
    $('couponStatus').textContent = 'Apply or clear the coupon before checkout.';
    $('coupon').focus();
    return;
  }
  placing = true;
  $('checkoutNotice').textContent = 'Placing your demo order…';
  const payload = { ...quotePayload(), address: $('address').value.trim(), expected_total: total() + fee - (applied?.discount || 0), payment_method: $('paymentMethod').value };
  const fingerprint = JSON.stringify(payload);
  try {
    if (checkoutAttempt?.fingerprint !== fingerprint) checkoutAttempt = { fingerprint, key: crypto.randomUUID() };
    renderCart();
    const order = await api('orders', { ...payload, request_key: checkoutAttempt.key });
    checkoutAttempt = null;
    $('checkoutForm').reset();
    cart = {};
    updateCart();
    $('cartModal').close();
    $('orderNotice').textContent = `Demo order ${order.id} placed. See its progress below.`;
    await historyRefresh();
    $('tracking').scrollIntoView();
    $('tracking-title').tabIndex = -1;
    $('tracking-title').focus({ preventScroll: true });
  } catch (error) {
    $('checkoutNotice').textContent = error.message;
    if (error.status === 409) await catalog().catch(() => {});
  } finally {
    placing = false;
    renderCart();
  }
};
$('orderHistory').onclick = async event => {
  const button = event.target.closest('[data-cancel]');
  if (!button) return;
  const reason = prompt('Cancel this demo order? Enter a reason.');
  if (!reason?.trim()) return;
  button.disabled = true;
  try {
    await api('orders/cancel', { id: button.dataset.cancel, reason });
    $('orderNotice').textContent = 'Demo order cancelled.';
    await historyRefresh();
  } catch (error) {
    $('orderNotice').textContent = error.message;
    button.disabled = false;
  }
};
catalog().catch(error => { $('restaurantGrid').textContent = error.message; });
historyRefresh();
setInterval(() => { if (!document.hidden) historyRefresh(); }, 4000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) historyRefresh(); });
