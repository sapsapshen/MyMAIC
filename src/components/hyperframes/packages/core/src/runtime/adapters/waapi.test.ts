import { describe, it, expect, vi } from "vitest";
import { createWaapiAdapter } from "./waapi";

type MutableAnimationDocument = Document & {
  getAnimations?: () => Animation[];
};

describe("waapi adapter", () => {
  it("has correct name", () => {
    expect(createWaapiAdapter().name).toBe("waapi");
  });

  it("seek pauses and sets currentTime on all animations", () => {
    const mockAnim = { pause: vi.fn(), currentTime: 0 } as unknown as Animation;
    const animationDocument = document as MutableAnimationDocument;
    animationDocument.getAnimations = vi.fn(() => [mockAnim]);

    const adapter = createWaapiAdapter();
    adapter.seek({ time: 2.5 });

    expect(mockAnim.pause).toHaveBeenCalled();
    expect(mockAnim.currentTime).toBe(2500); // seconds → ms

    delete animationDocument.getAnimations;
  });

  it("seek clamps negative time to 0", () => {
    const mockAnim = { pause: vi.fn(), currentTime: 0 } as unknown as Animation;
    const animationDocument = document as MutableAnimationDocument;
    animationDocument.getAnimations = vi.fn(() => [mockAnim]);

    const adapter = createWaapiAdapter();
    adapter.seek({ time: -3 });

    expect(mockAnim.currentTime).toBe(0);
    delete animationDocument.getAnimations;
  });

  it("pause pauses all animations", () => {
    const mockAnim = { pause: vi.fn(), currentTime: 0 } as unknown as Animation;
    const animationDocument = document as MutableAnimationDocument;
    animationDocument.getAnimations = vi.fn(() => [mockAnim]);

    const adapter = createWaapiAdapter();
    adapter.pause();

    expect(mockAnim.pause).toHaveBeenCalled();
    delete animationDocument.getAnimations;
  });

  it("handles missing getAnimations API", () => {
    const original = document.getAnimations;
    (document as Record<string, unknown>).getAnimations = undefined;

    const adapter = createWaapiAdapter();
    expect(() => adapter.seek({ time: 1 })).not.toThrow();
    expect(() => adapter.pause()).not.toThrow();

    document.getAnimations = original;
  });

  it("handles animation that throws on pause", () => {
    const mockAnim = {
      pause: vi.fn(() => {
        throw new Error("invalid state");
      }),
      currentTime: 0,
    } as unknown as Animation;
    const animationDocument = document as MutableAnimationDocument;
    animationDocument.getAnimations = vi.fn(() => [mockAnim]);

    const adapter = createWaapiAdapter();
    expect(() => adapter.seek({ time: 1 })).not.toThrow();

    delete animationDocument.getAnimations;
  });

  it("still sets currentTime when pause throws for an unresolved infinite animation", () => {
    const mockAnim = {
      pause: vi.fn(() => {
        throw new Error("invalid state");
      }),
      currentTime: 0,
    } as unknown as Animation;
    const animationDocument = document as MutableAnimationDocument;
    animationDocument.getAnimations = vi.fn(() => [mockAnim]);

    const adapter = createWaapiAdapter();
    adapter.seek({ time: 1.25 });

    expect(mockAnim.currentTime).toBe(1250);
    delete animationDocument.getAnimations;
  });

  it("discover is a no-op", () => {
    const adapter = createWaapiAdapter();
    expect(() => adapter.discover()).not.toThrow();
  });
});
