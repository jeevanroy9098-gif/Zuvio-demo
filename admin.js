let data = { orders: [], restaurants: [], menu: [], coupons: [] };
let refreshSequence = 0;
const stageActions = ['Accept order', 'Start preparing', 'Mark ready', 'Mark out for delivery', 'Mark delivered'];

function row(target, cells, action) {
  const tr = $(target).insertRow();
  for (const value of cells) tr.insertCell().textContent = value;
  const button = document.createElement('button');
  button.className = 'secondary';
  button.type = 'button';
  button.textContent = action[0];
  button.onclick = () => runAction(button, action[1], 'Demo listing updated.');
  tr.insertCell().append(button);
}
async function runAction(button, action, success) {
  button.disabled = true;
  try {
    await action();
    await refresh();
    msg(success);
  } catch (error) {
    msg(error.message);
  } finally {
    button.disabled = false;
  }
}
function renderOrders() {
  const query = $('search').value.toLowerCase().trim();
  const orders = data.orders.filter(order => [order.id, order.restaurant, order.area, order.address, order.status, ...order.items.map(item => item.name)]
    .some(value => value.toLowerCase().includes(query)));
  $('orders').innerHTML = orders.map(order => {
    const stage = stages.indexOf(order.status);
    const action = stageActions[stage];
    return `<article class="admin-order">
      <div class="row"><h3>${esc(order.restaurant)}</h3><span class="status">${esc(order.status)}</span></div>
      <p class="notice">${esc(order.id)} · ${esc(dateTime(order.created))}</p>
      <p class="notice">${order.items.map(item => `${esc(item.name)} × ${item.qty}`).join(', ')} · <strong>${money(order.total)}</strong></p>
      <p class="notice">${esc(order.address)} · ${esc(order.area)}</p>
      <p class="notice">${esc(order.payment.status)}</p>
      <div class="actions">
      ${action ? `<button type="button" class="primary" data-id="${esc(order.id)}" data-status="${esc(order.status)}">${action}</button>` : ''}
      ${stage >= 0 && stage <= 3 ? `<button type="button" class="secondary" data-cancel="${esc(order.id)}">Cancel demo order</button>` : ''}
      </div></article>`;
  }).join('') || `<p class="empty">${query ? 'No matching demo orders.' : 'Demo orders appear here after checkout on the storefront.'}</p>`;
}
async function refresh() {
  const sequence = ++refreshSequence;
  const response = await api('admin/data');
  if (sequence !== refreshSequence) return;
  data = response;
  $('ordersCount').textContent = data.orders.length;
  $('restCount').textContent = data.restaurants.filter(restaurant => restaurant.active).length;
  $('sales').textContent = money(data.orders.filter(order => order.status === 'Delivered').reduce((total, order) => total + order.total, 0));
  renderOrders();
  for (const table of ['restaurants', 'menu', 'coupons']) $(table).replaceChildren();
  const selected = $('restaurantSelect').value;
  $('restaurantSelect').replaceChildren();
  for (const restaurant of data.restaurants) {
    row('restaurants', [restaurant.name, restaurant.area, restaurant.active ? 'Active' : 'Paused'],
      [restaurant.active ? 'Pause' : 'Activate', () => api('admin/toggle', { kind: 'restaurants', id: restaurant.id })]);
    $('restaurantSelect').add(new Option(`${restaurant.name} · ${restaurant.area}`, restaurant.id));
  }
  if ([...$('restaurantSelect').options].some(option => option.value === selected)) $('restaurantSelect').value = selected;
  for (const dish of data.menu) {
    row('menu', [dish.name, dish.restaurant + ' · ' + dish.area, money(dish.price), dish.available ? 'Available' : 'Unavailable'],
      [dish.available ? 'Hide' : 'Show', () => api('admin/toggle', { kind: 'menu', id: dish.id })]);
  }
  for (const coupon of data.coupons) {
    row('coupons', [coupon.code, money(coupon.discount), money(coupon.minimum), coupon.active ? 'Active' : 'Paused'],
      [coupon.active ? 'Pause' : 'Activate', () => api('admin/coupon-toggle', { code: coupon.code })]);
  }
}
$('orders').onclick = event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.status) {
    runAction(button, () => api('admin/status', { id: button.dataset.id, expected: button.dataset.status }), 'Order status updated.');
  } else if (button.dataset.cancel) {
    const reason = prompt('Enter a reason for cancelling this demo order.');
    if (reason?.trim()) runAction(button, () => api('admin/cancel', { id: button.dataset.cancel, reason }), 'Demo order cancelled.');
  }
};
for (const [formId, route, success] of [
  ['restaurantForm', 'restaurant', 'Demo restaurant added.'], ['menuForm', 'menu', 'Demo dish added.'], ['couponForm', 'coupon', 'Demo coupon created.'],
]) {
  $(formId).onsubmit = event => {
    event.preventDefault();
    const form = event.currentTarget;
    runAction(event.submitter, async () => {
      await api('admin/' + route, values(form));
      form.reset();
    }, success);
  };
}
$('search').oninput = renderOrders;
$('refresh').onclick = () => refresh().catch(error => msg(error.message));
refresh().catch(error => {
  msg(error.message);
  $('orders').textContent = 'Demo orders could not load. Use Refresh orders to try again.';
});
