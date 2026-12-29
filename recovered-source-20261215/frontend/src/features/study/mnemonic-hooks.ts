'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  deleteMnemonic,
  deleteSavedWord,
  mnemonicsKey,
  readMnemonics,
  readSavedWords,
  saveMnemonic,
  savedWordsKey,
  saveWord,
  type MnemonicInput,
  type SavedWordInput,
} from './mnemonics';
import { resolveNotebookUserId } from './notebook-db';

export function useMnemonics(userId?: string | null) {
  const owner = resolveNotebookUserId(userId);
  return useQuery({
    queryKey: mnemonicsKey(owner),
    queryFn: () => readMnemonics(owner),
    retry: false,
  });
}

export function useSaveMnemonic(userId?: string | null) {
  const owner = resolveNotebookUserId(userId);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: MnemonicInput) => saveMnemonic(owner, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: mnemonicsKey(owner) }),
  });
}

export function useDeleteMnemonic(userId?: string | null) {
  const owner = resolveNotebookUserId(userId);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (conceptId: string) => deleteMnemonic(owner, conceptId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: mnemonicsKey(owner) }),
  });
}

export function useSavedWords(userId?: string | null) {
  const owner = resolveNotebookUserId(userId);
  return useQuery({
    queryKey: savedWordsKey(owner),
    queryFn: () => readSavedWords(owner),
    retry: false,
  });
}

export function useSaveWord(userId?: string | null) {
  const owner = resolveNotebookUserId(userId);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SavedWordInput) => saveWord(owner, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: savedWordsKey(owner) }),
  });
}

export function useDeleteSavedWord(userId?: string | null) {
  const owner = resolveNotebookUserId(userId);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (conceptId: string) => deleteSavedWord(owner, conceptId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: savedWordsKey(owner) }),
  });
}
