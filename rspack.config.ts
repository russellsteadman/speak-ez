import type { RspackOptions } from "@rspack/core";

export default {
  entry: {
    speakEZ: "./src/speakEZ.ts",
  },
  target: "web",
  mode: "production",
  output: {
    library: {
      type: "umd2",
    },
  },

  resolve: {
    extensions: [".ts", ".js"],
  },
  module: {
    rules: [
      {
        test: /\.ts$/,
        exclude: [/node_modules/],
        loader: "builtin:swc-loader",
        options: {
          jsc: {
            parser: {
              syntax: "typescript",
            },
          },
        },
        type: "javascript/auto",
      },
    ],
  },
} as RspackOptions;
