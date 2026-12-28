// src/pages/admin/ManageOrders.jsx
import { useEffect, useMemo, useState } from "react";
import { BookOpen, RefreshCw, ShieldCheck } from "lucide-react";
import styled from "styled-components";
import { useDispatch, useSelector } from "react-redux";
import { useToast } from "../components/Toast";

import {
  getAdminOrders,
  updateAdminOrder,
  deleteAdminOrder,
  markAdminOrderSeen,
  fulfillAdminOrder,
  cancelAdminOrder,
  refundAdminOrder,
  updateAdminOrderTracking,
} from "../lib/apiClient";

import {
  fetchManageOrdersStart,
  fetchManageOrdersSuccess,
  fetchManageOrdersFailure,
  setSelectedManageOrder,
  clearSelectedManageOrder,
  setEditManageOrder,
  updateManageOrderField,
  clearEditManageOrder,
  updateManageOrderStart,
  updateManageOrderSuccess,
  updateManageOrderFailure,
  deleteManageOrderStart,
  deleteManageOrderSuccess,
  deleteManageOrderFailure,
  setManageOrderSearch,
  setManageOrderFilter,
} from "../reducers/manageOrders/manageOrderActions";

// =======================
// Styled Components
// =======================

const Page = styled.main`
  --pc-bg: ${({theme}) => theme.mode === "light" ? "#f5ede4" : "#20130d"};
  --pc-panel: ${({theme}) => theme.mode === "light" ? "#fff9f2" : "#342116"};
  --pc-inset: ${({theme}) => theme.mode === "light" ? "#f0e3d5" : "#28190f"};
  --pc-accent: ${({theme}) => theme.mode === "light" ? "#885735" : "#d6b69f"};
  --pc-text: ${({theme}) => theme.colors.textPrimary};
  --pc-muted: ${({theme}) => theme.colors.textMuted};
  --pc-line: ${({theme}) => theme.colors.border};
  --pc-shadow: ${({theme}) => theme.mode === "light" ? "0 12px 30px #5a38251a" : "0 16px 36px #0005"};
  --pc-positive: ${({theme}) => theme.mode === "light" ? "#21673d" : "#a4e3bd"};
  --pc-negative: ${({theme}) => theme.mode === "light" ? "#a12c27" : "#ffb3ad"};
  --pc-warn: ${({theme}) => theme.mode === "light" ? "#8c5c21" : "#f7d594"};
  --pc-info: ${({theme}) => theme.mode === "light" ? "#245f85" : "#c8e3f8"};
  color-scheme: ${({theme}) => theme.mode === "light" ? "light" : "dark"};
  & * { box-sizing:border-box; }
  & button:focus-visible, & a:focus-visible, & input:focus-visible, & select:focus-visible, & textarea:focus-visible { outline:2px solid var(--pc-accent);outline-offset:3px; }
  @media(prefers-reduced-motion:reduce){ & *{animation-duration:.01ms!important;transition-duration:.01ms!important;} }
  min-height: 100vh;
  width: 100%;
  overflow-x: hidden;
  padding: 34px 20px 44px;
  background:radial-gradient(ellipse at 10% 0%,#b9875b23,transparent 46%),var(--pc-bg);
  color: var(--pc-text);

  @media (max-width: 520px) {
    padding: 22px 12px 34px;
  }
`;

const Inner = styled.div`
  width: 100%;
  max-width: 1440px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 22px;
  min-width: 0;
`;

const Header = styled.header`
  width: 100%;
  min-width: 0;
  padding: 26px;
  border-radius: ${({ theme }) => theme.radius.xl};
  background: radial-gradient(ellipse at 100% 0%,#b9875b26,transparent 65%),var(--pc-panel);
  border: 1px solid var(--pc-line);
  box-shadow: var(--pc-shadow);
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 18px;
  overflow: hidden;

  > div {
    min-width: 0;
  }

  @media (max-width: 520px) {
    padding: 20px;
    border-radius: ${({ theme }) => theme.radius.lg};
  }
`;

const Hook = styled.p`
  font-size: 12px;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: var(--pc-accent);
  margin-bottom: 8px;
  overflow-wrap: anywhere;

  @media (max-width: 520px) {
    font-size: 10px;
    letter-spacing: 0.14em;
  }
`;

const Title = styled.h1`
  font-size:clamp(2.2rem,4.7vw,4rem);
  line-height:1.08;

  letter-spacing: -0.04em;
  color:var(--pc-text);
  overflow-wrap: anywhere;
`;

const SubTitle = styled.p`
  margin-top: 12px;
  max-width: 680px;
  color: var(--pc-muted);
  line-height: 1.65;
  overflow-wrap: anywhere;
`;

const BadgeRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-content: flex-start;
  min-width: 0;
`;

const StatChip = styled.div`
  padding: 10px 14px;
  border-radius: ${({ theme }) => theme.radius.pill};
  background: var(--pc-inset);
  border: 1px solid var(--pc-line);
  font-size: 12px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  max-width: 100%;
  overflow-wrap: anywhere;
`;

const Layout = styled.section`
  width: 100%;
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0,1.1fr) minmax(0,1fr);
  gap: 20px;
  align-items: start;

  @media (max-width: 1120px) {
    grid-template-columns: 1fr;
  }
`;

const Panel = styled.section`
  width: 100%;
  min-width: 0;
  overflow: hidden;
  background: var(--pc-panel);
  border-radius: ${({ theme }) => theme.radius.lg};
  border: 1px solid var(--pc-line);
  box-shadow: var(--pc-shadow);
  padding: 18px;

  @media (max-width: 520px) {
    padding: 14px;
    border-radius: ${({ theme }) => theme.radius.md};
  }
`;

const PanelTop = styled.div`
  min-width: 0;
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: flex-start;
  margin-bottom: 14px;

  > div {
    min-width: 0;
  }

  @media (max-width: 560px) {
    flex-direction: column;
  }
`;

const PanelTitle = styled.h2`
  font-size: 15px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  overflow-wrap: anywhere;
`;

const PanelHint = styled.p`
  margin-top: 6px;
  font-size: 12px;
  color: var(--pc-muted);
  overflow-wrap: anywhere;
`;

const Filters = styled.div`
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 12px;
  min-width: 0;
`;

const Input = styled.input`
  flex: 1 1 220px;
  min-width: 0;
  width: 100%;
  padding: 11px 13px;
  border-radius: ${({ theme }) => theme.radius.sm};
  border: 1px solid var(--pc-line);
  background: var(--pc-inset);
  color: var(--pc-text);
  outline: none;

  &:focus {
    border-color: var(--pc-accent);
  }
`;

const Select = styled.select`
  width: 100%;
  min-width: 0;
  max-width: 100%;
  padding: 11px 13px;
  border-radius: ${({ theme }) => theme.radius.sm};
  border: 1px solid var(--pc-line);
  background: var(--pc-inset);
  color: var(--pc-text);
  outline: none;
`;

const FilterSelect = styled(Select)`
  flex: 0 1 220px;
`;

const TableWrap = styled.div`
  width: 100%;
  min-width: 0;
  overflow-x: auto;
  border-radius: ${({ theme }) => theme.radius.md};
  border: 1px solid var(--pc-line);
  background: var(--pc-inset);
`;

const TableHead = styled.div`
  display: grid;
  grid-template-columns:
    minmax(90px,1fr) minmax(90px,1.1fr) minmax(65px,.75fr) minmax(85px,.95fr) minmax(85px,.85fr);
  gap: 10px;
  padding: 12px 14px;
  background: rgba(214, 182, 159, 0.12);
  font-size: 11px;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: var(--pc-muted);

  > div {
    min-width: 0;
  }

  @media (max-width: 760px) {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 90px;

    div:nth-child(4),
    div:nth-child(5) {
      display: none;
    }
  }
`;

const TableBody = styled.div`
  max-height: 560px;
  overflow: auto;
`;

const Row = styled.button`
  all: unset;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  display: grid;
  grid-template-columns:
    minmax(90px,1fr) minmax(90px,1.1fr) minmax(65px,.75fr) minmax(85px,.95fr) minmax(85px,.85fr);
  gap: 10px;
  padding: 13px 14px;
  cursor: pointer;
  border-bottom: 1px solid var(--pc-line);
  background: ${({ $selected }) =>
    $selected ? "rgba(214,182,159,0.16)" : "transparent"};
  transition: 0.18s ease;

  &:disabled {cursor:wait;opacity:.75;}
  &:hover {
    background: rgba(214, 182, 159, 0.12);
    transform: translateY(-1px);
  }

  @media (max-width: 760px) {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 90px;

    div:nth-child(4),
    div:nth-child(5) {
      display: none;
    }
  }
`;

const Cell = styled.div`
  min-width: 0;
  font-size: 13px;
  display: flex;
  align-items: center;
  gap: 8px;
  overflow: hidden;

  span {
    min-width: 0;
  }
`;

const Mono = styled.span`
  display: inline-block;
  max-width: 100%;
  min-width: 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  overflow-wrap: anywhere;
  word-break: break-word;
  white-space: normal;
  line-height: 1.45;
`;

const TableMono = styled(Mono)`
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const Muted = styled.span`
  color: var(--pc-muted);
  font-size: 12px;
  overflow-wrap: anywhere;
`;

const Pill = styled.span`
  flex: 0 0 auto;
  padding: 5px 9px;
  border-radius: ${({ theme }) => theme.radius.pill};
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  white-space: nowrap;
  border: 1px solid
    ${({ $tone }) =>
      $tone === "success"
        ? "rgba(127,255,163,0.7)"
        : $tone === "danger"
          ? "rgba(255,120,120,0.75)"
          : $tone === "warn"
            ? "rgba(255,214,102,0.75)"
            : "rgba(255,255,255,0.3)"};
`;

const DetailGrid = styled.div`
  width: 100%;
  min-width: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 13px;

  @media (max-width: 700px) {
    grid-template-columns: 1fr;
  }
`;

const DetailCard = styled.div`
  min-width: 0;
  overflow: hidden;
  padding: 11px 12px;
  border-radius: ${({ theme }) => theme.radius.md};
  background: var(--pc-inset);
  border: 1px solid var(--pc-line);
`;

const DetailFull = styled(DetailCard)`
  grid-column: 1 / -1;
`;

const Label = styled.div`
  font-size: 10px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--pc-muted);
  margin-bottom: 5px;
  overflow-wrap: anywhere;
`;

const Value = styled.div`
  min-width: 0;
  max-width: 100%;
  font-size: 13px;
  line-height: 1.55;
  overflow-wrap: anywhere;
  word-break: break-word;
`;

const Textarea = styled.textarea`
  width: 100%;
  max-width: 100%;
  min-height: 92px;
  resize: vertical;
  box-sizing: border-box;
  padding: 12px;
  border-radius: ${({ theme }) => theme.radius.md};
  border: 1px solid var(--pc-line);
  background: var(--pc-inset);
  color: var(--pc-text);
  outline: none;
  overflow-wrap: anywhere;
`;

const ItemsBox = styled.div`
  width: 100%;
  min-width: 0;
  margin-top: 14px;
  padding: 12px;
  box-sizing: border-box;
  border-radius: ${({ theme }) => theme.radius.md};
  background: var(--pc-inset);
  border: 1px solid var(--pc-line);
  overflow: hidden;
`;

const ItemRow = styled.div`
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 14px;
  padding: 8px 0;
  border-bottom: 1px dashed rgba(255, 255, 255, 0.1);

  > div {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  strong {
    overflow-wrap: anywhere;
    word-break: break-word;
  }

  &:last-child {
    border-bottom: none;
  }

  @media (max-width: 520px) {
    grid-template-columns: 1fr;
    gap: 4px;
  }
`;

const ButtonRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 14px;

  @media (max-width: 520px) {
    flex-direction: column;
  }
`;

const Button = styled.button`
  border: none;
  border-radius: ${({ theme }) => theme.radius.pill};
  padding: 10px 15px;
  cursor: pointer;
  color: ${({$variant})=>["danger","success"].includes($variant) ? "#fff9f2" : $variant === "primary" ? "#28180e" : "var(--pc-text)"};
  text-transform: uppercase;
  letter-spacing: 0.12em;
  font-size: 11px;
  background: ${({ $variant }) =>
    $variant === "primary"
      ? `linear-gradient(135deg,#ead2bb,#c38e62)`
      : $variant === "danger"
        ? "linear-gradient(135deg, #ff5252, #8f1111)"
        : $variant === "success"
          ? "linear-gradient(135deg, #2ecc71, #145a32)"
          : "var(--pc-inset)"};
  box-shadow: var(--pc-shadow);
  opacity: ${({ disabled }) => (disabled ? 0.55 : 1)};
  pointer-events: ${({ disabled }) => (disabled ? "none" : "auto")};
  max-width: 100%;

  &:hover {
    transform: translateY(-1px);
  }

  @media (max-width: 520px) {
    width: 100%;
  }
  display:inline-flex;align-items:center;justify-content:center;gap:7px;
`;

const Empty = styled.div`
  padding: 26px;
  text-align: center;
  color: var(--pc-muted);
  overflow-wrap: anywhere;
`;

const ErrorText = styled.div`
  margin-top: 12px;
  color: var(--pc-negative);
  font-size: 13px;
  overflow-wrap: anywhere;
`;

const Skeleton = styled.div`
  height: 48px;
  border-bottom: 1px solid var(--pc-line);
  background: linear-gradient(
    90deg,
    rgba(255, 255, 255, 0.06),
    rgba(255, 255, 255, 0.02),
    rgba(255, 255, 255, 0.06)
  );
`;

// =======================
// Helpers
// =======================

const getOrderId = (order) => order?._id || order?.id || "";

const getCustomerName = (order) =>
  order?.user?.name ||
  order?.customerName ||
  order?.userName ||
  "Unknown customer";

const getCustomerEmail = (order) => order?.user?.email || order?.email || "—";

const formatMoney = (value, currency = "USD") => {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  try { return new Intl.NumberFormat("en-US",{style:"currency",currency:currency || "USD"}).format(value); }
  catch { return "—"; }
};
const orderItems = order => Array.isArray(order?.items) ? order.items : [];
const includesType = (order,type) => orderItems(order).some(item => item?.productType === type);
const ebookOrder = order => orderItems(order).some(item => item?.productType === "ebook" || item?.productModel === "Ebook");
const shippingOrder = order => order?.shipping?.required === true || includesType(order,"product");

const formatDate = (value) => {
  if (!value) return "—";
  return new Date(value).toLocaleString();
};

const getStatusTone = (status) => {
  const s = String(status || "").toLowerCase();

  if (["paid", "completed", "fulfilled", "delivered"].includes(s))
    return "success";
  if (["new", "pending", "processing", "on_hold", "shipped"].includes(s))
    return "warn";
  if (["cancelled", "refunded", "failed"].includes(s)) return "danger";

  return "neutral";
};

const normalizeOrders = (res) => {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.orders)) return res.orders;
  if (Array.isArray(res?.data?.orders)) return res.data.orders;
  return [];
};

const getReturnedOrder = (res) => res?.data || res?.order || res;

// =======================
// Component
// =======================

const ManageOrders = () => {
  const dispatch = useDispatch();
  const { push } = useToast();
  const [itemType, setItemType] = useState("all");

  const {
    orders,
    selectedOrder,
    editOrder,
    loading,
    updating,
    deleting,
    error,
    search,
    filter,
  } = useSelector((state) => state.manageOrders);

  const protectedEbook = ebookOrder(editOrder) || ebookOrder(selectedOrder);
  const busy = loading || updating || deleting;
  const toast = (title, variant = "info") => {
    push({ title, variant });
  };

  const loadOrders = async () => {
    try {
      dispatch(fetchManageOrdersStart());

      const res = await getAdminOrders();
      const list = normalizeOrders(res);

      dispatch(fetchManageOrdersSuccess(list));

      if (list.length > 0) {
        dispatch(setSelectedManageOrder(list[0]));
        dispatch(setEditManageOrder(list[0]));
      } else {
        dispatch(clearSelectedManageOrder());
        dispatch(clearEditManageOrder());
      }

      toast(`Loaded ${list.length} orders.`, "success");
    } catch (err) {
      const msg =
        err?.response?.data?.message || err.message || "Failed to load orders.";
      dispatch(fetchManageOrdersFailure(msg));
      toast(msg, "error");
    }
  };

  useEffect(() => {
    loadOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredOrders = useMemo(() => {
    const q = String(search || "")
      .toLowerCase()
      .trim();

    return orders.filter((order) => {
      const id = getOrderId(order).toLowerCase();
      const customer = getCustomerName(order).toLowerCase();
      const email = getCustomerEmail(order).toLowerCase();
      const status = String(order?.status || "").toLowerCase();
      const payment = String(order?.paymentStatus || "").toLowerCase();

      const titles = orderItems(order).map(item=>item.title || "").join(" ").toLowerCase();
      const matchesSearch =
        !q || id.includes(q) || customer.includes(q) || email.includes(q) || titles.includes(q);

      const matchesFilter =
        filter === "all" || status === filter || payment === filter;

      return matchesSearch && matchesFilter && (itemType === "all" || includesType(order,itemType));
    });
  }, [orders, search, filter, itemType]);

  const stats = useMemo(() => {
    const total = orders.length;
    const totals = new Map();
    for (const order of orders) {
      if (order?.paymentStatus !== "paid" || typeof order.total !== "number" || !Number.isFinite(order.total) || order.total < 0) continue;
      const currency = String(order.currency || "").toUpperCase();
      if (/^[A-Z]{3}$/.test(currency)) totals.set(currency,(totals.get(currency) || 0) + order.total);
    }
    const paidTotals = [...totals].map(([currency,total])=>formatMoney(total,currency)).join(" · ") || "—";
    const paid = orders.filter((o) => o.paymentStatus === "paid").length;
    const unseen = orders.filter((o) => !o.isSeenByAdmin).length;

    return { total, paidTotals, paid, unseen };
  }, [orders]);

  const selectOrder = async (order) => {
    if (busy) return;
    dispatch(setSelectedManageOrder(order));
    dispatch(setEditManageOrder(order));

    if (order && !order.isSeenByAdmin) {
      try {
        const res = await markAdminOrderSeen(getOrderId(order));
        dispatch(updateManageOrderSuccess(getReturnedOrder(res)));
      } catch {
        // Do not block admin viewing if seen update fails.
      }
    }
  };

  const saveOrder = async () => {
    if (!editOrder || busy || protectedEbook) return;

    try {
      dispatch(updateManageOrderStart());

      const payload = {
        status: editOrder.status,
        paymentStatus: editOrder.paymentStatus,
        note: editOrder.note,
        isSeenByAdmin: editOrder.isSeenByAdmin,
      };

      const res = await updateAdminOrder(getOrderId(editOrder), payload);
      const updated = getReturnedOrder(res);

      dispatch(updateManageOrderSuccess(updated));
      dispatch(setSelectedManageOrder(updated));
      toast("Order saved successfully.", "success");
    } catch (err) {
      const msg =
        err?.response?.data?.message || err.message || "Failed to save order.";
      dispatch(updateManageOrderFailure(msg));
      toast(msg, "error");
    }
  };

  const saveTracking = async () => {
    if (!editOrder || busy || protectedEbook || !shippingOrder(editOrder)) return;

    try {
      dispatch(updateManageOrderStart());

      const res = await updateAdminOrderTracking(getOrderId(editOrder), {
        carrier: editOrder?.shipping?.carrier || "",
        trackingNumber: editOrder?.shipping?.trackingNumber || "",
        trackingUrl: editOrder?.shipping?.trackingUrl || "",
      });

      const updated = getReturnedOrder(res);

      dispatch(updateManageOrderSuccess(updated));
      dispatch(setSelectedManageOrder(updated));
      dispatch(setEditManageOrder(updated));

      toast("Tracking updated successfully.", "success");
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err.message ||
        "Failed to update tracking.";

      dispatch(updateManageOrderFailure(msg));
      toast(msg, "error");
    }
  };

  const quickAction = async (type) => {
    if (!selectedOrder || busy || protectedEbook || !["fulfill","cancel","refund"].includes(type)) return;
    if (type !== "fulfill" && !window.confirm(`Confirm ${type} for this order?`)) return;

    const id = getOrderId(selectedOrder);
    const note = editOrder?.note || "";

    try {
      dispatch(updateManageOrderStart());

      let res;

      if (type === "fulfill") res = await fulfillAdminOrder(id, note);
      if (type === "cancel") res = await cancelAdminOrder(id, note);
      if (type === "refund") res = await refundAdminOrder(id, note);

      const updated = getReturnedOrder(res);

      dispatch(updateManageOrderSuccess(updated));
      dispatch(setSelectedManageOrder(updated));
      dispatch(setEditManageOrder(updated));

      toast(`Order ${type} action completed.`, "success");
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err.message ||
        `Failed to ${type} order.`;
      dispatch(updateManageOrderFailure(msg));
      toast(msg, "error");
    }
  };

  const removeOrder = async () => {
    if (!selectedOrder || busy || protectedEbook) return;

    const ok = window.confirm(
      "Delete this order permanently? This cannot be undone.",
    );
    if (!ok) return;

    const id = getOrderId(selectedOrder);

    try {
      dispatch(deleteManageOrderStart());

      await deleteAdminOrder(id);

      dispatch(deleteManageOrderSuccess(id));
      toast("Order deleted successfully.", "success");
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err.message ||
        "Failed to delete order.";
      dispatch(deleteManageOrderFailure(msg));
      toast(msg, "error");
    }
  };

  return (
    <>
      <Page>
        <Inner>
          <Header>
            <div>
              <Hook>Sales & fulfillment</Hook>
              <Title>Manage orders</Title>
              <SubTitle>
                Review customer purchases, payment states and fulfillment records.
              </SubTitle>
            </div>

            <BadgeRow>
              <StatChip>{stats.total} loaded orders</StatChip>
              <StatChip>{stats.paidTotals} · paid order totals</StatChip>
              <StatChip>{stats.paid} Paid</StatChip>
              <StatChip>{stats.unseen} New</StatChip>
            </BadgeRow>
          </Header>

          <Layout>
            <Panel>
              <PanelTop>
                <div>
                  <PanelTitle>Order records</PanelTitle>
                  <PanelHint>
                    {filteredOrders.length} matching orders of {orders.length} loaded
                  </PanelHint>
                </div>

                <Button type="button" onClick={loadOrders} disabled={busy}>
                  <RefreshCw size={15}/> {loading ? "Refreshing…" : "Refresh"}
                </Button>
              </PanelTop>

              <Filters>
                <Input
                  aria-label="Search orders"
                  placeholder="Order ID, customer, email or item title…"
                  value={search}
                  onChange={(e) =>
                    dispatch(setManageOrderSearch(e.target.value))
                  }
                />

                <FilterSelect
                  aria-label="Order or payment status"
                  value={filter}
                  onChange={(e) =>
                    dispatch(setManageOrderFilter(e.target.value))
                  }
                >
                  <option value="all">All Orders</option>
                  <option value="new">New</option>
                  <option value="processing">Processing</option>
                  <option value="fulfilled">Fulfilled</option>
                  <option value="shipped">Shipped</option>
                  <option value="delivered">Delivered</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="refunded">Refunded</option>
                  <option value="on_hold">On Hold</option>
                  <option value="paid">Paid</option>
                  <option value="pending">Payment Pending</option>
                  <option value="failed">Failed</option>
                </FilterSelect>
                <FilterSelect aria-label="Item type" value={itemType} onChange={e=>setItemType(e.target.value)}>
                  <option value="all">All item types</option><option value="ebook">eBooks</option><option value="product">Physical products</option><option value="course">Courses</option><option value="subscription">Subscriptions</option><option value="booking">Bookings</option><option value="other">Other</option>
                </FilterSelect>
              </Filters>

              <TableWrap>
                <TableHead>
                  <div>Order</div>
                  <div>Customer</div>
                  <div>Total</div>
                  <div>Status</div>
                  <div>Date</div>
                </TableHead>

                <TableBody>
                  {loading && (
                    <>
                      <Skeleton />
                      <Skeleton />
                      <Skeleton />
                    </>
                  )}

                  {!loading && filteredOrders.length === 0 && (
                    <Empty>No matching orders found.</Empty>
                  )}

                  {!loading && !error &&
                    filteredOrders.map((order) => {
                      const id = getOrderId(order);
                      const selected = getOrderId(selectedOrder) === id;

                      return (
                        <Row
                          key={id}
                          type="button"
                          $selected={selected}
                          aria-pressed={selected}
                          disabled={busy}
                          onClick={() => selectOrder(order)}
                        >
                          <Cell>
                            {!order.isSeenByAdmin && (
                              <Pill $tone="warn">New</Pill>
                            )}
                            <TableMono title={id}>#{id.slice(-8).toUpperCase()}</TableMono>
                            {ebookOrder(order) && <BookOpen size={14} aria-label="eBook order"/>}
                          </Cell>

                          <Cell>
                            <TableMono>{getCustomerName(order)}</TableMono>
                          </Cell>

                          <Cell>
                            {formatMoney(order.total, order.currency)}
                          </Cell>

                          <Cell>
                            <StatusStack><Pill $tone={getStatusTone(order.paymentStatus)}>{order.paymentStatus || "Unknown"}</Pill><Muted>{order.status || "—"}</Muted></StatusStack>
                          </Cell>

                          <Cell>
                            <Muted>{formatDate(order.createdAt)}</Muted>
                          </Cell>
                        </Row>
                      );
                    })}
                </TableBody>
              </TableWrap>

              {error && <ErrorText>{error}</ErrorText>}
            </Panel>

            <Panel>
              <PanelTop>
                <div>
                  <PanelTitle>Order Detail</PanelTitle>
                  <PanelHint>
                    Review order details and available management actions.
                  </PanelHint>
                </div>

                {selectedOrder && (
                  <Button
                    type="button"
                    onClick={() => {
                      dispatch(clearSelectedManageOrder());
                      dispatch(clearEditManageOrder());
                    }}
                  >
                    Clear
                  </Button>
                )}
              </PanelTop>

              {!editOrder && <Empty>Select an order to manage it.</Empty>}

              {editOrder && (
                <>
                  {protectedEbook && <ReadOnlyNotice><ShieldCheck size={20}/><div><strong>eBook order · payment-managed</strong><p>Payment, access, refunds and revocations are managed by the Stripe checkout lifecycle. This generic order form is read-only for eBook orders. Review the matching Stripe payment before taking a payment action.</p></div></ReadOnlyNotice>}
                  <DetailGrid>
                    <DetailFull>
                      <Label>Order ID</Label>
                      <Value>
                        <Mono>{getOrderId(editOrder)}</Mono>
                      </Value>
                    </DetailFull>

                    <DetailCard>
                      <Label>Customer</Label>
                      <Value>{getCustomerName(editOrder)}</Value>
                    </DetailCard>

                    <DetailCard>
                      <Label>Email</Label>
                      <Value>{getCustomerEmail(editOrder)}</Value>
                    </DetailCard>

                    <DetailCard>
                      <Label>Total</Label>
                      <Value>
                        {formatMoney(editOrder.total, editOrder.currency)}
                      </Value>
                    </DetailCard>

                    <DetailCard><Label>Subtotal</Label><Value>{formatMoney(editOrder.subtotal,editOrder.currency)}</Value></DetailCard>
                    <DetailCard><Label>Discount</Label><Value>{formatMoney(editOrder.discount,editOrder.currency)}</Value></DetailCard>
                    <DetailCard>
                      <Label>Status</Label>
                      <Select
                        disabled={busy || protectedEbook}
                        value={editOrder.status || ""}
                        onChange={(e) =>
                          dispatch(
                            updateManageOrderField("status", e.target.value),
                          )
                        }
                      >
                        <option value="" disabled>Unknown</option>
                        <option value="new">New</option>
                        <option value="processing">Processing</option>
                        <option value="fulfilled">Fulfilled</option>
                        <option value="shipped">Shipped</option>
                        <option value="delivered">Delivered</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                        <option value="refunded">Refunded</option>
                        <option value="on_hold">On Hold</option>
                      </Select>
                    </DetailCard>

                    <DetailCard>
                      <Label>Payment</Label>
                      <Select
                        disabled={busy || protectedEbook}
                        value={editOrder.paymentStatus || ""}
                        onChange={(e) =>
                          dispatch(
                            updateManageOrderField(
                              "paymentStatus",
                              e.target.value,
                            ),
                          )
                        }
                      >
                        <option value="" disabled>Unknown</option>
                        <option value="pending">Pending</option>
                        <option value="paid">Paid</option>
                        <option value="failed">Failed</option>
                        <option value="refunded">Refunded</option>
                      </Select>
                    </DetailCard>

                    <DetailFull>
                      <Label>Stripe Session</Label>
                      <Value>
                        <Mono>{editOrder.stripeSessionId || "—"}</Mono>
                      </Value>
                    </DetailFull>

                    <DetailFull>
                      <Label>Transaction</Label>
                      <Value>
                        <Mono>{editOrder.transactionId || "—"}</Mono>
                      </Value>
                    </DetailFull>

                    <DetailCard>
                      <Label>Created</Label>
                      <Value>{formatDate(editOrder.createdAt)}</Value>
                    </DetailCard>

                    <DetailCard>
                      <Label>Updated</Label>
                      <Value>{formatDate(editOrder.updatedAt)}</Value>
                    </DetailCard>
                  </DetailGrid>

                  <ItemsBox>
                    <Label>Line Items</Label>

                    {Array.isArray(editOrder.items) &&
                    editOrder.items.length > 0 ? (
                      editOrder.items.map((item, index) => (
                        <ItemRow key={`${getOrderId(editOrder)}-${index}`}>
                          <div>
                            <strong>{item.title || "Item"}</strong>
                            <br />
                            <Muted>
                              {item.productType || "item"} •{" "}
                              {item.productModel || "model"}
                            </Muted>
                          </div>

                          <div>
                            <Muted>
                              x{item.quantity || 1} •{" "}
                              {formatMoney(item.unitPrice, item.currency)}
                            </Muted>
                          </div>
                        </ItemRow>
                      ))
                    ) : (
                      <Muted>No items attached.</Muted>
                    )}
                  </ItemsBox>

                  {shippingOrder(editOrder) && (
                  <ItemsBox>
                    <Label>Shipping & Tracking</Label>
                    <DetailGrid>
                      <DetailCard>
                        <Label>Full Name</Label>
                        <Value>
                          {editOrder?.shippingAddress?.fullName || "—"}
                        </Value>
                      </DetailCard>

                      <DetailCard>
                        <Label>Email</Label>
                        <Value>
                          {editOrder?.shippingAddress?.email || "—"}
                        </Value>
                      </DetailCard>

                      <DetailCard>
                        <Label>Phone</Label>
                        <Value>
                          {editOrder?.shippingAddress?.phone || "—"}
                        </Value>
                      </DetailCard>

                      <DetailFull>
                        <Label>Address</Label>
                        <Value>
                          {[
                            editOrder?.shippingAddress?.line1,
                            editOrder?.shippingAddress?.line2,
                            editOrder?.shippingAddress?.city,
                            editOrder?.shippingAddress?.state,
                            editOrder?.shippingAddress?.postalCode,
                            editOrder?.shippingAddress?.country,
                          ]
                            .filter(Boolean)
                            .join(", ") || "—"}
                        </Value>
                      </DetailFull>
                    </DetailGrid>

                    <DetailGrid>
                      <DetailCard>
                        <Label>Carrier</Label>
                        <Select disabled={busy || protectedEbook}
                          value={editOrder?.shipping?.carrier || ""}
                          onChange={(e) =>
                            dispatch(
                              updateManageOrderField("shipping", {
                                ...(editOrder.shipping || {}),
                                carrier: e.target.value,
                              }),
                            )
                          }
                        >
                          <option value="">Select Carrier</option>
                          <option value="usps">USPS</option>
                          <option value="ups">UPS</option>
                          <option value="fedex">FedEx</option>
                          <option value="dhl">DHL</option>
                          <option value="other">Other</option>
                        </Select>
                      </DetailCard>

                      <DetailCard>
                        <Label>Tracking Number</Label>
                        <Input disabled={busy || protectedEbook}
                          value={editOrder?.shipping?.trackingNumber || ""}
                          placeholder="Enter tracking number..."
                          onChange={(e) =>
                            dispatch(
                              updateManageOrderField("shipping", {
                                ...(editOrder.shipping || {}),
                                trackingNumber: e.target.value,
                              }),
                            )
                          }
                        />
                      </DetailCard>

                      <DetailFull>
                        <Label>Tracking URL</Label>
                        <Input disabled={busy || protectedEbook}
                          value={editOrder?.shipping?.trackingUrl || ""}
                          placeholder="https://carrier.com/track/..."
                          onChange={(e) =>
                            dispatch(
                              updateManageOrderField("shipping", {
                                ...(editOrder.shipping || {}),
                                trackingUrl: e.target.value,
                              }),
                            )
                          }
                        />
                      </DetailFull>
                    </DetailGrid>

                    <ButtonRow>
                      <Button
                        type="button"
                        $variant="primary"
                        disabled={busy || protectedEbook}
                        onClick={saveTracking}
                      >
                        {updating ? "Saving..." : "Save Tracking"}
                      </Button>
                    </ButtonRow>
                  </ItemsBox>
                  )}

                  <ItemsBox>
                    <Label>Admin Note</Label>
                    <Textarea
                      disabled={busy || protectedEbook}
                      value={editOrder.note || ""}
                      placeholder="Add internal fulfillment note..."
                      onChange={(e) =>
                        dispatch(updateManageOrderField("note", e.target.value))
                      }
                    />
                  </ItemsBox>

                  {!protectedEbook && (
                  <ButtonRow>
                    <Button
                      type="button"
                      $variant="primary"
                      disabled={busy}
                      onClick={saveOrder}
                    >
                      {updating ? "Saving..." : "Save Changes"}
                    </Button>

                    <Button
                      type="button"
                      $variant="success"
                      disabled={busy}
                      onClick={() => quickAction("fulfill")}
                    >
                      Fulfill
                    </Button>

                    <Button
                      type="button"
                      disabled={busy}
                      onClick={() => quickAction("cancel")}
                    >
                      Cancel
                    </Button>

                    <Button
                      type="button"
                      disabled={busy}
                      onClick={() => quickAction("refund")}
                    >
                      Refund
                    </Button>

                    <Button
                      type="button"
                      $variant="danger"
                      disabled={busy}
                      onClick={removeOrder}
                    >
                      {deleting ? "Deleting..." : "Delete"}
                    </Button>
                  </ButtonRow>
                  )}

                  {error && <ErrorText>{error}</ErrorText>}
                </>
              )}
            </Panel>
          </Layout>
        </Inner>
      </Page>
    </>
  );
};

export default ManageOrders;

const ReadOnlyNotice = styled.div`
  display:flex;align-items:flex-start;gap:12px;border-radius:14px;padding:14px;margin-bottom:18px;background:var(--pc-inset);color:var(--pc-accent);
  svg{flex-shrink:0;} strong{font-size:14px;} p{font-size:12px;line-height:1.55;color:var(--pc-muted);margin:7px 0 0;}
`;
const StatusStack = styled.span`display:grid;gap:5px;justify-items:start;min-width:0;`;
