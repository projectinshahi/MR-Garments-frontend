import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/errors";
import type { ReceiptOptions } from "@/lib/api/types";

import { RecordReceiptScreen } from "./record-receipt-screen";

const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }), usePathname: () => "/receiving/new" }));
const post = vi.fn();
vi.mock("@/lib/api/client", () => ({ apiClient: { post: (...args: unknown[]) => post(...args) } }));
const success = vi.fn();
vi.mock("@/lib/feedback", async (original) => ({ ...(await original<typeof import("@/lib/feedback")>()), notifySuccess: (m: string) => success(m) }));
const toastError = vi.fn();
vi.mock("sonner", () => ({ toast: { error: (m: string) => toastError(m) } }));

const options: ReceiptOptions = {
  offices: [
    { id: "loc-gz", name: "Guangzhou office" },
    { id: "loc-yw", name: "Yiwu office" },
  ],
  orders: [
    {
      orderId: "o35",
      po: "PO-2035",
      supplier: "Shenzhen Apparel",
      currency: "CNY",
      // Received so far: 700 jackets x 60 (the order's value, owner rule of 2026-11-23); PO value 1,200 x 60.
      orderValueCny: 42000,
      poValueCny: 72000,
      outstandingCny: 32000,
      lines: [
        { orderLineId: "l1", item: "Men's jackets", unit: "pcs", ordered: 1200, receivedEarlier: 700, unitPriceCny: 60 },
        { orderLineId: "l2", item: "Care labels", unit: "pcs", ordered: 1200, receivedEarlier: 700, unitPriceCny: 0 },
      ],
    },
    {
      orderId: "o40",
      po: "PO-2040",
      supplier: "Foshan Fabrics",
      currency: "CNY",
      // Nothing received yet: value 0 (awaiting goods), PO value 1,000 m x 5.
      orderValueCny: 0,
      poValueCny: 5000,
      outstandingCny: 0,
      lines: [{ orderLineId: "l9", item: "Cotton fabric", unit: "m", ordered: 1000, receivedEarlier: 0, unitPriceCny: 5 }],
    },
  ],
};
const data = { options, receipts: [], receivedBy: "Chen Yu", today: "2026-10-27", canApprove: false };

beforeEach(() => vi.clearAllMocks());

async function fillPo2035(user: ReturnType<typeof userEvent.setup>, jackets: string) {
  await user.type(screen.getByRole("textbox", { name: "Bundles received now" }), "9");
  await user.type(screen.getByRole("textbox", { name: "Supplier delivery note no." }), "DN-88214");
  await user.type(screen.getByRole("textbox", { name: "Received now, Men's jackets" }), jackets);
  await user.type(screen.getByRole("textbox", { name: "Received now, Care labels" }), "500");
}

describe("RecordReceiptScreen", () => {
  it("shows the first order, today and the signed-in user, and recalculates the payment", async () => {
    const user = userEvent.setup();
    render(<RecordReceiptScreen data={data} />);
    expect(screen.getByRole("combobox", { name: "Order" })).toHaveValue("o35");
    expect(screen.getByLabelText(/Received on/)).toHaveValue("2026-10-27");
    expect(screen.getByRole("textbox", { name: "Received by" })).toHaveValue("Chen Yu");
    expect(screen.getByText("Partly received")).toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "Received now, Men's jackets" }), "460");
    // An order is worth what is received: 460 more jackets add 27,600 to the 42,000 so far; the short 40 add nothing.
    expect(screen.getByText("Received now: 460 pcs × ¥60")).toBeInTheDocument();
    expect(screen.getByText("Order value after this receipt").nextSibling).toHaveTextContent("¥ 69,600");
    expect(screen.queryByText(/Short:/)).not.toBeInTheDocument();
    expect(screen.getByText("No deliveries yet.")).toBeInTheDocument();
  });

  it("hides the payment card when REC-2 withholds the money (China staff); Management still sees it", async () => {
    const user = userEvent.setup();
    const staff: ReceiptOptions = {
      ...options,
      orders: options.orders.map((o) => ({
        ...o,
        orderValueCny: null, poValueCny: null,
        outstandingCny: null,
        lines: o.lines.map((line) => ({ ...line, unitPriceCny: null })),
      })),
    };
    const { unmount } = render(<RecordReceiptScreen data={{ ...data, options: staff }} />);
    await user.type(screen.getByRole("textbox", { name: "Received now, Men's jackets" }), "460");
    expect(screen.queryByRole("heading", { name: "Effect on payment" })).not.toBeInTheDocument();
    expect(screen.queryByText(/¥/)).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Deliveries for PO-2035" })).toBeInTheDocument();
    unmount();

    render(<RecordReceiptScreen data={data} />);
    expect(screen.getByRole("heading", { name: "Effect on payment" })).toBeInTheDocument();
    expect(screen.getByText("¥ 72,000")).toBeInTheDocument();
  });

  it("reads the outstanding from the ledger and hides the card while the supplier account is held", () => {
    const { unmount } = render(<RecordReceiptScreen data={data} />);
    expect(screen.getByText("PO value (ordered)").nextSibling).toHaveTextContent("¥ 72,000");
    expect(screen.getByText("Order value received so far").nextSibling).toHaveTextContent("¥ 42,000");
    expect(screen.getByText("Outstanding before this receipt").nextSibling).toHaveTextContent("¥ 32,000");
    unmount();
    const held: ReceiptOptions = { ...options, orders: options.orders.map((o) => ({ ...o, outstandingCny: null })) };
    render(<RecordReceiptScreen data={{ ...data, options: held }} />);
    expect(screen.queryByRole("heading", { name: "Effect on payment" })).not.toBeInTheDocument();
  });

  it("takes more than was ordered: the line shows Over by, no remark is needed, and the quantity is sent as typed", async () => {
    const user = userEvent.setup();
    post.mockResolvedValue({ receipt: { id: "r9" } });
    render(<RecordReceiptScreen data={data} />);
    await fillPo2035(user, "949");
    const jackets = screen.getByText("Men's jackets", { selector: "td" }).closest("tr")!;
    expect(within(jackets).getAllByRole("cell").at(-1)).toHaveTextContent(/^Over by 449 pcs$/); // 700 + 949 of 1,200
    expect(screen.queryByText(/left to receive/)).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: /Short remark/ })).toHaveAttribute("aria-required", "false");
    await user.click(screen.getByRole("button", { name: "Save receipt" }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0]![1]).toMatchObject({
      shortRemark: "",
      lines: [
        { orderLineId: "l1", quantity: 949 },
        { orderLineId: "l2", quantity: 500 },
      ],
    });
  });

  it("offers a fully received order, labelled; shows each line's remaining or over-received and its status after this receipt", async () => {
    const user = userEvent.setup();
    const done = { ...options.orders[1]!, orderId: "o41", po: "PO-2041", lines: [{ orderLineId: "l7", item: "Cotton fabric", unit: "m", ordered: 1000, receivedEarlier: 1080, unitPriceCny: 5 }] };
    render(<RecordReceiptScreen data={{ ...data, options: { ...options, orders: [...options.orders, done] } }} />);
    const picker = screen.getByRole("combobox", { name: "Order" });
    expect(within(picker).getAllByRole("option").map((o) => o.textContent)).toEqual(["PO-2035", "PO-2040", "PO-2041 (fully received)"]);
    const status = (item: string) => within(screen.getByText(item, { selector: "td" }).closest("tr")!).getAllByRole("cell").at(-1);

    // 700 of 1,200 so far: 460 now leaves 40 short, 500 completes the line, 520 takes it 20 over.
    expect(screen.getByText("Men's jackets", { selector: "td" }).closest("tr")).toHaveTextContent("Remaining 500 pcs");
    expect(status("Men's jackets")).toHaveTextContent("Short 500 pcs");
    const jackets = screen.getByRole("textbox", { name: "Received now, Men's jackets" });
    for (const [typed, after] of [["460", "Short 40 pcs"], ["500", "Complete"], ["520", "Over by 20 pcs"]] as const) {
      await user.clear(jackets);
      await user.type(jackets, typed);
      expect(status("Men's jackets")).toHaveTextContent(after);
    }

    // 1,080 of 1,000 so far: 40 more is taken, with no remark needed.
    await user.selectOptions(picker, "o41");
    expect(screen.getByText("Fully received")).toBeInTheDocument();
    expect(screen.getByText("Cotton fabric", { selector: "td" }).closest("tr")).toHaveTextContent("Over-received 80 m");
    expect(status("Cotton fabric")).toHaveTextContent("Over by 80 m");
    await user.type(screen.getByRole("textbox", { name: "Received now, Cotton fabric" }), "40");
    expect(status("Cotton fabric")).toHaveTextContent("Over by 120 m");
    expect(screen.getByRole("textbox", { name: /Short remark/ })).toHaveAttribute("aria-required", "false");
  });

  it("asks for at least one quantity", async () => {
    const user = userEvent.setup();
    render(<RecordReceiptScreen data={data} />);
    await user.type(screen.getByRole("textbox", { name: "Bundles received now" }), "0");
    await user.click(screen.getByRole("button", { name: "Save receipt" }));
    expect(await screen.findByText("Enter what was received for at least one item.")).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it("posts exactly the REC-3 body, says so and goes to the list", async () => {
    const user = userEvent.setup();
    post.mockResolvedValue({ receipt: { id: "r9" } });
    render(<RecordReceiptScreen data={data} />);
    await user.selectOptions(screen.getByRole("combobox", { name: /Received at office/ }), "loc-yw");
    await fillPo2035(user, "460");
    await user.type(screen.getByRole("textbox", { name: /Short remark/ }), "40 jackets not delivered.");
    await user.click(screen.getByRole("button", { name: "Save receipt" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/receiving"));
    expect(post).toHaveBeenCalledWith("/receipts", {
      orderId: "o35",
      receivedOn: "2026-10-27",
      locationId: "loc-yw",
      bundles: 9,
      deliveryNote: "DN-88214",
      shortRemark: "40 jackets not delivered.",
      lines: [
        { orderLineId: "l1", quantity: 460 },
        { orderLineId: "l2", quantity: 500 },
      ],
    });
    expect(success).toHaveBeenCalledWith("Receipt saved");
    // The push loads the list fresh: no refresh to render it twice.
    expect(refresh).not.toHaveBeenCalled();
  });

  // Owner rule of 2026-11-23, 6: a receipt that re-settles a final landed cost needs a Management approval and reason.
  it("asks Management for the reason when REC-3 answers final_settlement_approval, then resends with it", async () => {
    const user = userEvent.setup();
    const message = "This receipt changes the payments that settle PO-2001, whose landed cost is already final. A Management user must approve it with a reason.";
    post.mockRejectedValueOnce(new ApiError(409, "final_settlement_approval", message)).mockResolvedValueOnce({ receipt: { id: "r9" } });
    render(<RecordReceiptScreen data={{ ...data, canApprove: true }} />);
    await fillPo2035(user, "500");
    await user.click(screen.getByRole("button", { name: "Save receipt" }));
    const dialog = await screen.findByRole("dialog", { name: "Approve a change to a final landed cost?" });
    expect(dialog).toHaveTextContent(message);
    await user.click(within(dialog).getByRole("button", { name: "Approve and save" }));
    expect(within(dialog).getByText("Enter the reason for approving this change.")).toBeInTheDocument();
    await user.type(within(dialog).getByRole("textbox", { name: /Reason/ }), "Late delivery agreed with the owner");
    await user.click(within(dialog).getByRole("button", { name: "Approve and save" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/receiving"));
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[1]![1]).toMatchObject({ orderId: "o35", finalSettlementApproval: { reason: "Late delivery agreed with the owner" } });
    expect(post.mock.calls[0]![1]).not.toHaveProperty("finalSettlementApproval");
  });

  it("only shows the API's message to a user who can't approve, and saves nothing", async () => {
    const user = userEvent.setup();
    const message = "This receipt changes the payments that settle PO-2001, whose landed cost is already final. A Management user must approve it with a reason.";
    post.mockRejectedValue(new ApiError(409, "final_settlement_approval", message));
    render(<RecordReceiptScreen data={data} />);
    await fillPo2035(user, "500");
    await user.click(screen.getByRole("button", { name: "Save receipt" }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith(message));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("switches the lines with the order", async () => {
    const user = userEvent.setup();
    post.mockResolvedValue({ receipt: { id: "r9" } });
    render(<RecordReceiptScreen data={data} />);
    await user.selectOptions(screen.getByRole("combobox", { name: "Order" }), "o40");
    expect(screen.queryByRole("textbox", { name: "Received now, Men's jackets" })).not.toBeInTheDocument();
    expect(screen.queryByText("Partly received")).not.toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "Bundles received now" }), "2");
    await user.type(screen.getByRole("textbox", { name: "Received now, Cotton fabric" }), "1000");
    await user.click(screen.getByRole("button", { name: "Save receipt" }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0]![1]).toMatchObject({ orderId: "o40", lines: [{ orderLineId: "l9", quantity: 1000 }] });
  });

  it("shows the API's 422 field error under its field", async () => {
    const user = userEvent.setup();
    post.mockRejectedValue(new ApiError(422, "validation_failed", "Some fields need attention.", { bundles: "Enter the bundles." }));
    render(<RecordReceiptScreen data={data} />);
    await fillPo2035(user, "460");
    await user.type(screen.getByRole("textbox", { name: /Short remark/ }), "40 to follow.");
    await user.click(screen.getByRole("button", { name: "Save receipt" }));
    expect(await screen.findByText("Enter the bundles.")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Bundles received now" })).toHaveFocus();
    expect(push).not.toHaveBeenCalled();
  });

  it("marks the short remark required only while a line is still short", async () => {
    const user = userEvent.setup();
    render(<RecordReceiptScreen data={data} />);
    const remark = screen.getByRole("textbox", { name: /Short remark/ });
    expect(remark).toHaveAttribute("aria-required", "true");
    expect(screen.getByText(/Short remark/)).toHaveTextContent("Short remark *");
    await fillPo2035(user, "500");
    expect(remark).toHaveAttribute("aria-required", "false");
    expect(screen.getByText(/Short remark/)).not.toHaveTextContent("*");
  });

  it("blocks a short receipt without a remark in the browser", async () => {
    const user = userEvent.setup();
    render(<RecordReceiptScreen data={data} />);
    await fillPo2035(user, "460");
    await user.type(screen.getByRole("textbox", { name: /Short remark/ }), "   ");
    await user.click(screen.getByRole("button", { name: "Save receipt" }));
    expect(await screen.findByText("Add a remark about the short items.")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: /Short remark/ })).toHaveFocus();
    expect(post).not.toHaveBeenCalled();
  });

  it("saves a complete receipt with no remark", async () => {
    const user = userEvent.setup();
    post.mockResolvedValue({ receipt: { id: "r9" } });
    render(<RecordReceiptScreen data={data} />);
    await fillPo2035(user, "500");
    await user.click(screen.getByRole("button", { name: "Save receipt" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/receiving"));
    expect(post.mock.calls[0]![1]).toMatchObject({ shortRemark: "" });
  });

  it("shows every API field message: orderId and shortRemark under their fields, unknown ones as toasts", async () => {
    const user = userEvent.setup();
    post.mockRejectedValue(
      new ApiError(422, "validation_failed", "Some fields need attention.", {
        orderId: "Choose an order from the list.",
        shortRemark: "Add a remark about the short items.",
        form: "Something about the whole receipt.",
      }),
    );
    render(<RecordReceiptScreen data={data} />);
    await fillPo2035(user, "500");
    await user.click(screen.getByRole("button", { name: "Save receipt" }));
    expect(await screen.findByText("Choose an order from the list.")).toBeInTheDocument();
    expect(screen.getByText("Add a remark about the short items.")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Order" })).toHaveFocus();
    expect(toastError).toHaveBeenCalledWith("Something about the whole receipt.");
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
  });

  it("shows the 409 order_not_receivable message", async () => {
    const user = userEvent.setup();
    post.mockRejectedValue(new ApiError(409, "order_not_receivable", "This order is past receiving and can't take more receipts."));
    render(<RecordReceiptScreen data={data} />);
    await fillPo2035(user, "500");
    await user.click(screen.getByRole("button", { name: "Save receipt" }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith("This order is past receiving and can't take more receipts."));
    expect(push).not.toHaveBeenCalled();
  });

  it("says when there is no active China office and doesn't post without one", async () => {
    const user = userEvent.setup();
    render(<RecordReceiptScreen data={{ ...data, options: { ...options, offices: [] } }} />);
    const office = screen.getByRole("combobox", { name: /Received at office/ });
    expect(office).toHaveValue("");
    expect(within(office).getAllByRole("option").map((o) => o.textContent)).toEqual(["No active China office"]);
    await fillPo2035(user, "500");
    await user.click(screen.getByRole("button", { name: "Save receipt" }));
    expect(await screen.findByText("Choose an office.")).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it("has no photo or draft stubs", () => {
    render(<RecordReceiptScreen data={data} />);
    expect(screen.queryByRole("button", { name: "Attach photo" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save draft" })).not.toBeInTheDocument();
  });
});
